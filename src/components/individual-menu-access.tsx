"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale } from "@/components/locale-provider";
import { Alert, Button, LoadingState, Panel } from "@/components/ui/controls";
import { useNotice } from "@/components/ui/notice";
import { adminApi, AdminApiError, jsonRequest } from "@/lib/admin/client";
import type { UserMenuSettings } from "@/lib/admin/user-menu-access";
import { ROLE_LABELS, type ToggleableRole } from "@/lib/rbac";

type MenuSetting = UserMenuSettings["menus"][number];

export type SelectedAccessUser = {
  userId: string;
  displayName: string;
  role: ToggleableRole;
};

export function IndividualMenuAccess({ user, onClose }: { user: SelectedAccessUser; onClose: () => void }) {
  const { t } = useLocale();
  const setNotice = useNotice();
  const [menus, setMenus] = useState<MenuSetting[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyKey, setBusyKey] = useState("");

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
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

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
    <Panel className="admin-panel user-editor">
      <div className="admin-section-head">
        <div>
          <h2>{t("Akses menu untuk {0}", { 0: user.displayName })}</h2>
          <p className="muted">
            {t(ROLE_LABELS[user.role])} · {t("Pengaturan per pengguna mengesampingkan pengaturan peran. Pengaturan ini dihapus saat peran berubah.")}
          </p>
        </div>
        <Button type="button" className="text-button" onClick={onClose}>{t("Tutup")}</Button>
      </div>
      {error && (
        <Alert role="alert">
          {t(error)}{" "}
          <Button type="button" className="text-button" disabled={Boolean(busyKey)} onClick={() => void load()}>{t("Muat Ulang")}</Button>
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
                  {setting.locked ? t("Wajib") : setting.override === null ? `${t("Ikuti peran")} (${t(setting.enabled ? "Aktif" : "Nonaktif")})` : t(setting.enabled ? "Aktif" : "Nonaktif")}
                </small>
              </div>
              {setting.locked ? (
                <span className="admin-pill enabled">{t("Wajib")}</span>
              ) : (
                <select
                  className="text-field access-select"
                  aria-label={t("Akses {0} untuk {1}", { 0: t(setting.label), 1: user.displayName })}
                  aria-busy={busyKey === setting.menuKey}
                  disabled={Boolean(busyKey)}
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
    </Panel>
  );
}
