"use client";

import { useCallback, useState } from "react";
import { useLocale } from "@/components/locale-provider";
import { Alert, Button, LoadingState, Panel } from "@/components/ui/controls";
import { DataTable } from "@/components/ui/data-table";
import { useNotice } from "@/components/ui/notice";
import { adminApi, jsonRequest } from "@/lib/admin/client";
import { usePolling } from "@/lib/use-polling";

type ServingItem = {
  id: string;
  tableNumber: string;
  menuName: string;
  quantity: number;
  note: string | null;
  orderNote: string | null;
};

export function PosServing() {
  const { t } = useLocale();
  const setNotice = useNotice();
  const [items, setItems] = useState<ServingItem[] | null>(null);
  const [busy, setBusy] = useState("");
  const [loadError, setLoadError] = useState(false);
  const [serveError, setServeError] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setItems(await adminApi<ServingItem[]>("/api/staff/serving"));
      setLoadError(false);
    } catch {
      setLoadError(true);
    }
  }, []);
  usePolling(refresh);

  async function serve(item: ServingItem) {
    setBusy(item.id);
    setServeError(false);
    try {
      await adminApi(`/api/staff/order-items/${item.id}/served`, jsonRequest("PATCH", { served: true }));
      setItems((previous) => previous?.filter((entry) => entry.id !== item.id) ?? null);
      setNotice({ text: "Item ditandai sebagai sudah disajikan.", subject: item.menuName });
    } catch {
      setServeError(true);
    } finally {
      await refresh();
      setBusy("");
    }
  }

  return <Panel className="admin-panel">
    <div className="admin-section-head">
      <h2>{t("Antrean penyajian")}</h2>
      <Button className="secondary-button" onClick={() => void refresh()}>{t("Segarkan")}</Button>
    </div>
    {loadError && <Alert role="alert">{t("Antrean penyajian belum dapat dimuat.")}</Alert>}
    {serveError && <Alert role="alert">{t("Item belum dapat ditandai sebagai sudah disajikan.")}</Alert>}
    {!items ? !loadError && <LoadingState variant="table">{t("Memuat antrean penyajian…")}</LoadingState> :
      items.length ? <DataTable caption={t("Antrean penyajian")} revision={JSON.stringify(items)}
        columns={[t("Meja"), t("Menu"), t("Jumlah"), t("Catatan"), t("Tindakan")]}>
        {items.map((item) => <tr key={item.id}>
          <th scope="row">{item.tableNumber}</th>
          <td>{item.menuName}</td>
          <td>{item.quantity}</td>
          <td>{item.note || item.orderNote ? <>{item.note && <div>{item.note}</div>}{item.orderNote && <div>{item.orderNote}</div>}</> : "—"}</td>
          <td><Button className="secondary-button" disabled={Boolean(busy)} aria-busy={busy === item.id}
            onClick={() => void serve(item)}>{t("Tandai sudah disajikan")}</Button></td>
        </tr>)}
      </DataTable> : <p className="empty-state">{t("Tidak ada item yang menunggu penyajian.")}</p>}
  </Panel>;
}
