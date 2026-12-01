"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale } from "@/components/locale-provider";
import { useNotice } from "@/components/ui/notice";
import { adminApi, jsonRequest } from "@/lib/admin/client";
import { Alert, Button, LoadingState, Panel } from "@/components/ui/controls";
import { DataTable } from "@/components/ui/data-table";

type MenuAccessRow = {
  menuKey: string;
  label: string;
  CASHIER: boolean;
  ADMIN: boolean;
};

export function AdminMenuAccess() {
  const { t } = useLocale();
  const setNotice = useNotice();
  const [rows, setRows] = useState<MenuAccessRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminApi<MenuAccessRow[]>("/api/admin/menu-access");
      setRows(data);
      setError("");
    } catch {
      setError("Pengaturan akses menu belum dapat dimuat.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function toggle(menuKey: string, role: "CASHIER" | "ADMIN", current: boolean) {
    const id = `${role}:${menuKey}`;
    setBusyKey(id);
    setError("");
    try {
      await adminApi("/api/admin/menu-access", jsonRequest("PATCH", { role, menuKey, enabled: !current }));
      setRows((prev) =>
        prev.map((row) => (row.menuKey === menuKey ? { ...row, [role]: !current } : row)),
      );
      setNotice({ text: `Akses menu diperbarui untuk ${role}.`, subject: menuKey });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Gagal memperbarui akses menu.");
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <div className="admin-stack">
      <Panel className="admin-panel">
        <div className="admin-section-head">
          <div>
            <h2>{t("Akses Menu (RBAC)")}</h2>
            <p className="muted">{t("Aktifkan atau nonaktifkan akses menu untuk setiap peran pengguna.")}</p>
          </div>
        </div>
        {error && <Alert role="alert">{t(error)}</Alert>}
        {loading ? (
          <LoadingState variant="table">{t("Memuat akses menu…")}</LoadingState>
        ) : (
          <DataTable
            revision={JSON.stringify(rows)}
            caption={t("Matriks akses menu")}
            columns={[t("Menu"), t("Rute"), t("Kasir"), t("Admin")]}
          >
            {rows.map((row) => (
              <tr key={row.menuKey}>
                <th scope="row">{t(row.label)}</th>
                <td><code>{row.menuKey}</code></td>
                <td>
                  <Button
                    className={row.CASHIER ? "primary-button" : "secondary-button"}
                    disabled={busyKey === `CASHIER:${row.menuKey}`}
                    onClick={() => void toggle(row.menuKey, "CASHIER", row.CASHIER)}
                  >
                    {row.CASHIER ? t("Aktif") : t("Nonaktif")}
                  </Button>
                </td>
                <td>
                  <Button
                    className={row.ADMIN ? "primary-button" : "secondary-button"}
                    disabled={busyKey === `ADMIN:${row.menuKey}`}
                    onClick={() => void toggle(row.menuKey, "ADMIN", row.ADMIN)}
                  >
                    {row.ADMIN ? t("Aktif") : t("Nonaktif")}
                  </Button>
                </td>
              </tr>
            ))}
          </DataTable>
        )}
      </Panel>
    </div>
  );
}
