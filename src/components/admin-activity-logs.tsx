"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale } from "@/components/locale-provider";
import { adminApi } from "@/lib/admin/client";
import { formatDate } from "@/lib/time";
import { Alert, Button, LoadingState, Panel } from "@/components/ui/controls";
import { DataTable } from "@/components/ui/data-table";

type ActivityLogRow = {
  id: string;
  actorType: string;
  actorName: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  reason: string | null;
  details: Record<string, unknown>;
  createdAt: string;
};

function formatDetails(row: ActivityLogRow): string {
  if (row.reason) return row.reason;
  const entries = Object.entries(row.details ?? {});
  if (!entries.length) return "—";
  return entries.map(([key, value]) => `${key}: ${typeof value === "object" ? JSON.stringify(value) : String(value)}`).join(" · ");
}

export function AdminActivityLogs() {
  const { t, locale } = useLocale();
  const [logs, setLogs] = useState<ActivityLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminApi<ActivityLogRow[]>("/api/admin/activity-logs");
      setLogs(data);
      setError("");
    } catch {
      setError("Log aktivitas belum dapat dimuat.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  return (
    <div className="admin-stack">
      <Panel className="admin-panel">
        <div className="admin-section-head">
          <div>
            <h2>{t("Log Aktivitas")}</h2>
            <p className="muted">{t("Riwayat tindakan pengguna dan sistem (khusus Admin / Pemilik).")}</p>
          </div>
          <Button className="secondary-button" disabled={loading} onClick={() => void load()}>
            {t("Muat Ulang")}
          </Button>
        </div>
        {error && <Alert role="alert">{t(error)}</Alert>}
        {loading ? (
          <LoadingState variant="table">{t("Memuat log aktivitas…")}</LoadingState>
        ) : logs.length ? (
          <DataTable
            revision={JSON.stringify(logs)}
            caption={t("Daftar log aktivitas")}
            columns={[t("No."), t("Waktu"), t("Aktor"), t("Aksi"), t("Entitas"), t("Detail")]}
          >
            {logs.map((row, index) => (
              <tr key={row.id}>
                <td>{index + 1}</td>
                <td className="date-cell">{formatDate(row.createdAt, locale)}</td>
                <td>{row.actorName ?? row.actorType}</td>
                <th scope="row"><code>{row.action}</code></th>
                <td>{row.entityType}</td>
                <td style={{ overflowWrap: "anywhere" }}>{formatDetails(row)}</td>
              </tr>
            ))}
          </DataTable>
        ) : (
          <p className="empty-state">{t("Belum ada log aktivitas.")}</p>
        )}
      </Panel>
    </div>
  );
}
