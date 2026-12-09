"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useLocale } from "@/components/locale-provider";
import { useNotice } from "@/components/ui/notice";
import { adminApi, jsonRequest } from "@/lib/admin/client";
import { Alert, Button, LoadingState, Selection, Switch } from "@/components/ui/controls";
import { isMenuLocked, ROLE_LABELS, TEAM_ROLES, type ToggleableRole } from "@/lib/rbac";

type MenuAccessRow = {
  menuKey: string;
  label: string;
  access: Record<ToggleableRole, boolean | null>;
};

export function AdminMenuAccess({ onClose }: { onClose: () => void }) {
  const { t } = useLocale();
  const setNotice = useNotice();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [rows, setRows] = useState<MenuAccessRow[]>([]);
  const [role, setRole] = useState<ToggleableRole>("CASHIER");
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);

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

  async function toggle(row: MenuAccessRow, current: boolean) {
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

  const eligibleRows = rows.filter((row) => row.access[role] !== null);

  return (
    <dialog
      ref={dialogRef}
      className="app-dialog pos-dialog access-modal"
      aria-labelledby="role-access-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!busyKey) onClose();
      }}
    >
      <div className="admin-section-head">
        <div>
          <h2 id="role-access-title">{t("Akses Bawaan Peran")}</h2>
          <p className="muted" style={{ margin: "2px 0 0" }}>
            {t("Atur akses setiap peran ke fitur yang tersedia.")}
          </p>
        </div>
        <Button type="button" className="text-button" disabled={Boolean(busyKey)} onClick={onClose}>
          {t("Tutup")}
        </Button>
      </div>
      <div style={{ marginBottom: 12 }}>
        <Selection
          label="Peran"
          kind="segments"
          value={role}
          onChange={(value) => setRole(value as ToggleableRole)}
          options={TEAM_ROLES.map((value) => ({ value, label: t(ROLE_LABELS[value]) }))}
        />
      </div>
      {error && <Alert role="alert">{t(error)}</Alert>}
      {loading ? (
        <LoadingState variant="table">{t("Memuat akses menu…")}</LoadingState>
      ) : (
        <div className="access-menu-grid">
          {eligibleRows.map((row) => {
            const enabled = row.access[role] === true;
            const locked = isMenuLocked(row.menuKey, role);
            return (
              <div key={row.menuKey} className="access-menu-card">
                <span className="access-menu-label">{t(row.label)}</span>
                <Switch
                  label={`${t(row.label)} (${t(ROLE_LABELS[role])})`}
                  checked={enabled}
                  disabled={locked || Boolean(busyKey)}
                  stateLabels={locked ? { on: "Wajib", off: "Nonaktif" } : undefined}
                  onChange={() => void toggle(row, enabled)}
                />
              </div>
            );
          })}
        </div>
      )}
    </dialog>
  );
}
