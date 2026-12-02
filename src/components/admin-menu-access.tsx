"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale } from "@/components/locale-provider";
import { useNotice } from "@/components/ui/notice";
import { adminApi, jsonRequest } from "@/lib/admin/client";
import { Alert, LoadingState, Panel, Switch } from "@/components/ui/controls";
import { DataTable } from "@/components/ui/data-table";
import { isMenuLocked, ROLE_LABELS, TEAM_ROLES, type ToggleableRole } from "@/lib/rbac";
import { WorkspaceTabs } from "@/components/ui/workspace-tabs";
import { IndividualMenuAccess } from "@/components/individual-menu-access";

type MenuAccessRow = {
  menuKey: string;
  label: string;
  panel: "STAFF" | "ADMIN";
  access: Record<ToggleableRole, boolean | null>;
};

const accessTabs = [
  { value: "general", label: "Umum" },
  { value: "individual", label: "Per Pengguna" },
] as const;

export function AdminMenuAccess() {
  const [scope, setScope] = useState<"general" | "individual">("general");
  return <WorkspaceTabs label="Cakupan akses menu" tabs={accessTabs} value={scope} onChange={setScope}>
    {scope === "general" ? <RoleMenuAccess /> : <IndividualMenuAccess />}
  </WorkspaceTabs>;
}

function RoleMenuAccess() {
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

  async function toggle(row: MenuAccessRow, role: ToggleableRole, current: boolean) {
    const { menuKey } = row;
    const id = `${role}:${menuKey}`;
    setBusyKey(id);
    setError("");
    try {
      await adminApi("/api/admin/menu-access", jsonRequest("PATCH", { role, menuKey, enabled: !current }));
      setRows((prev) =>
        prev.map((entry) => entry.menuKey === menuKey ? { ...entry, access: { ...entry.access, [role]: !current } } : entry),
      );
      setNotice({ text: "Akses menu diperbarui.", subject: t(row.label) });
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
            <p className="muted">{t("Atur akses setiap peran ke fitur yang tersedia.")}</p>
          </div>
        </div>
        {error && <Alert role="alert">{t(error)}</Alert>}
        {loading ? (
          <LoadingState variant="table">{t("Memuat akses menu…")}</LoadingState>
        ) : (
          <DataTable
            revision={JSON.stringify(rows)}
            caption={t("Matriks akses menu")}
            columns={[t("Menu"), t("Area"), ...TEAM_ROLES.map((role) => t(ROLE_LABELS[role]))]}
          >
            {rows.map((row) => (
              <tr key={row.menuKey}>
                <th scope="row">
                  <div>{t(row.label)}</div>
                </th>
                <td>
                  <span className="admin-pill">
                    {t(row.panel === "STAFF" ? "Ruang kerja POS" : "Manajemen")}
                  </span>
                </td>
                {TEAM_ROLES.map((role) => {
                  const enabled = row.access[role];
                  const locked = isMenuLocked(row.menuKey, role);
                  return <td key={role}>{enabled === null ? <span aria-label={t("Tidak tersedia")}>—</span> :
                    <Switch
                      label={`${t(row.label)} (${t(ROLE_LABELS[role])})`}
                      checked={enabled}
                      disabled={locked || Boolean(busyKey)}
                      stateLabels={locked ? { on: "Wajib", off: "Nonaktif" } : undefined}
                      onChange={() => void toggle(row, role, enabled)}
                    />}
                  </td>;
                })}
              </tr>
            ))}
          </DataTable>
        )}
      </Panel>
    </div>
  );
}
