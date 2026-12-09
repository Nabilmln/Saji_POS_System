"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useLocale } from "@/components/locale-provider";
import { Alert, Button, Input, LoadingState, PasswordInput } from "@/components/ui/controls";
import { useNotice } from "@/components/ui/notice";
import { StatusBadge } from "@/components/ui/status-badge";
import { adminApi, AdminApiError, jsonRequest } from "@/lib/admin/client";
import type { UserMenuSettings } from "@/lib/admin/user-menu-access";
import { ROLE_LABELS, type ToggleableRole } from "@/lib/rbac";

type MenuSetting = UserMenuSettings["menus"][number];

export type SelectedAccessUser = {
  userId: string;
  displayName: string;
  role: ToggleableRole;
  isActive: boolean;
};

export function IndividualMenuAccess({
  user,
  initialCredentials = null,
  busy = false,
  onToggleSystemAccess,
  onClose,
}: {
  user: SelectedAccessUser;
  initialCredentials?: { email: string; password: string } | null;
  busy?: boolean;
  onToggleSystemAccess: () => Promise<void>;
  onClose: () => void;
}) {
  const { t } = useLocale();
  const setNotice = useNotice();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [menus, setMenus] = useState<MenuSetting[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyKey, setBusyKey] = useState("");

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
    setError("");
    try {
      const data = await adminApi<UserMenuSettings>(`/api/admin/menu-access/people/${user.userId}?role=${user.role}`);
      setMenus(data.menus);
    } catch {
      setError("Daftar pengguna belum dapat dimuat. Coba lagi.");
    } finally {
      setLoading(false);
    }
  }, [user.userId, user.role]);

  useEffect(() => {
    if (!user.isActive) return;
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load, user.isActive]);

  async function update(menu: MenuSetting, value: string) {
    const enabled = value === "default" ? null : value === "allow";
    setBusyKey(menu.menuKey);
    setError("");
    try {
      const saved = await adminApi<{ override: boolean | null; enabled: boolean }>(
        `/api/admin/menu-access/people/${user.userId}`,
        jsonRequest("PATCH", { role: user.role, menuKey: menu.menuKey, enabled }),
      );
      setMenus((current) =>
        current.map((entry) => entry.menuKey !== menu.menuKey ? entry : { ...entry, override: saved.override, enabled: saved.enabled }),
      );
      setNotice({ text: "Akses menu diperbarui.", subject: user.displayName });
    } catch (cause) {
      setError(
        cause instanceof AdminApiError && cause.code === "STAFF_ROLE_CHANGED"
          ? "Peran pengguna telah berubah. Muat ulang pengaturan akses."
          : cause instanceof Error ? cause.message : "Gagal memperbarui akses menu.",
      );
    } finally {
      setBusyKey("");
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="app-dialog pos-dialog access-modal"
      aria-labelledby="access-modal-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy && !busyKey) onClose();
      }}
    >
      <div className="admin-section-head">
        <div>
          <h2 id="access-modal-title">{t("Akses menu untuk {0}", { 0: user.displayName })}</h2>
          <p className="muted" style={{ margin: "2px 0 0" }}>
            {t(ROLE_LABELS[user.role])}
          </p>
        </div>
        <Button type="button" className="text-button" disabled={busy || Boolean(busyKey)} onClick={onClose}>
          {t("Tutup")}
        </Button>
      </div>

      {initialCredentials && (
        <div className="credential-preview" style={{ marginBottom: 12 }}>
          <label>{t("Email")}<Input readOnly value={initialCredentials.email} /></label>
          <label>{t("Kata sandi")}<PasswordInput readOnly autoComplete="off" value={initialCredentials.password} /></label>
          <p className="detail-note" style={{ margin: 0 }}>{t("Salin dan bagikan secara pribadi. Kredensial ini hilang saat ditutup atau halaman dimuat ulang.")}</p>
        </div>
      )}

      <div className="access-system-box">
        <div>
          <strong>{t("Akses Sistem")}</strong>
          <p className="muted" style={{ margin: "2px 0 0", fontSize: 11.5 }}>
            {t(user.isActive ? "Pengguna dapat masuk ke sistem sesuai peran dan akses menu." : "Pengguna ini tidak memiliki akses login ke sistem.")}
          </p>
        </div>
        <div className="admin-actions" style={{ marginTop: 0 }}>
          <StatusBadge status={user.isActive ? "ACTIVE" : "INACTIVE"} />
          <Button
            type="button"
            className="secondary-button"
            disabled={busy || Boolean(busyKey)}
            onClick={() => void onToggleSystemAccess()}
          >
            {t(user.isActive ? "Nonaktifkan" : "Aktifkan")}
          </Button>
        </div>
      </div>

      {user.isActive && (
        <>
          <p className="muted" style={{ fontSize: 11.5, margin: "12px 0 10px" }}>
            {t("Pengaturan per pengguna mengesampingkan pengaturan peran. Pengaturan ini dihapus saat peran berubah.")}
          </p>
          {error && (
            <Alert role="alert">
              {t(error)}{" "}
              <Button type="button" className="text-button" disabled={Boolean(busyKey)} onClick={() => void load()}>
                {t("Muat Ulang")}
              </Button>
            </Alert>
          )}
          {loading ? (
            <LoadingState variant="table">{t("Memuat akses menu…")}</LoadingState>
          ) : (
            <div className="access-menu-grid">
              {menus.map((setting) => (
                <div key={setting.menuKey} className="access-menu-card">
                  <div>
                    <span className="access-menu-label">{t(setting.label)}</span>
                    <small className="table-secondary">
                      {setting.locked
                        ? t("Wajib")
                        : setting.override === null
                          ? `${t("Ikuti peran")} (${t(setting.enabled ? "Aktif" : "Nonaktif")})`
                          : t(setting.enabled ? "Aktif" : "Nonaktif")}
                    </small>
                  </div>
                  {setting.locked ? (
                    <span className="admin-pill enabled">{t("Wajib")}</span>
                  ) : (
                    <select
                      className="text-field access-select"
                      aria-label={t("Akses {0} untuk {1}", { 0: t(setting.label), 1: user.displayName })}
                      aria-busy={busyKey === setting.menuKey}
                      disabled={busy || Boolean(busyKey)}
                      value={setting.override === null ? "default" : setting.override ? "allow" : "deny"}
                      onChange={(event) => void update(setting, event.target.value)}
                    >
                      <option value="default">{t("Ikuti peran")}</option>
                      <option value="allow">{t("Izinkan")}</option>
                      <option value="deny">{t("Tolak")}</option>
                    </select>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </dialog>
  );
}
