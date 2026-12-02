"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale } from "@/components/locale-provider";
import { Alert, Button, LoadingState, Panel, Selection } from "@/components/ui/controls";
import { DataTable } from "@/components/ui/data-table";
import { useNotice } from "@/components/ui/notice";
import { adminApi, jsonRequest } from "@/lib/admin/client";
import type { MenuAccessPerson, UserMenuSettings } from "@/lib/admin/user-menu-access";
import { ROLE_LABELS } from "@/lib/rbac";

export function IndividualMenuAccess() {
  const { t } = useLocale();
  const [people, setPeople] = useState<MenuAccessPerson[] | null>(null);
  const [userId, setUserId] = useState("");
  const [error, setError] = useState(false);

  const loadPeople = useCallback(async () => {
    setError(false);
    try {
      setPeople(await adminApi<MenuAccessPerson[]>("/api/admin/menu-access/people"));
    } catch {
      setError(true);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadPeople(), 0);
    return () => window.clearTimeout(timer);
  }, [loadPeople]);

  const selected = people?.find((person) => person.userId === userId);
  return <Panel className="admin-panel user-menu-settings">
    {error ? <Alert>{t("Daftar pengguna belum dapat dimuat. Coba lagi.")}{" "}
      <Button className="text-button" onClick={() => void loadPeople()}>{t("Muat Ulang")}</Button>
    </Alert> : !people ? <LoadingState variant="table">{t("Memuat pengguna…")}</LoadingState> :
      people.length === 0 ? <p className="empty-state">{t("Belum ada akun tim.")}</p> :
        <Selection className="menu-person-picker" label="Pengguna" kind="dropdown" value={userId} onChange={setUserId}
          options={[
            { value: "", label: t("Pilih pengguna") },
            ...people.map((person) => ({
              value: person.userId,
              label: person.email ? `${person.displayName} · ${person.email}` : person.displayName,
            })),
          ]} />}
    {selected && <PersonMenuSettings key={selected.userId} person={selected} />}
  </Panel>;
}

function PersonMenuSettings({ person }: { person: MenuAccessPerson }) {
  const { t } = useLocale();
  const setNotice = useNotice();
  const [settings, setSettings] = useState<UserMenuSettings | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const url = `/api/admin/menu-access/people/${person.userId}`;

  const loadSettings = useCallback(async () => {
    setError("");
    try {
      setSettings(await adminApi<UserMenuSettings>(url));
    } catch {
      setError("Pengaturan akses menu belum dapat dimuat.");
    }
  }, [url]);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadSettings(), 0);
    return () => window.clearTimeout(timer);
  }, [loadSettings]);

  async function update(menu: UserMenuSettings["menus"][number], value: string) {
    if (!settings) return;
    const enabled = value === "default" ? null : value === "allow";
    setBusy(menu.menuKey);
    setError("");
    try {
      await adminApi(url, jsonRequest("PATCH", { role: settings.role, menuKey: menu.menuKey, enabled }));
      setNotice({ text: "Akses menu diperbarui.", subject: person.displayName });
      await loadSettings();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Gagal memperbarui akses menu.");
    } finally {
      setBusy("");
    }
  }

  return <div className="person-menu-settings">
    {error && <Alert>{t(error)}{" "}<Button className="text-button" onClick={() => void loadSettings()}>{t("Muat Ulang")}</Button></Alert>}
    {!settings ? !error && <LoadingState variant="table">{t("Memuat akses menu…")}</LoadingState> : <>
      <div className="admin-section-head">
        <div>
          <h2>{t("Akses menu untuk {0}", { 0: person.displayName })}</h2>
          <p className="muted">{t("Pengaturan per pengguna mengesampingkan pengaturan peran. Pengaturan ini dihapus saat peran berubah.")}</p>
        </div>
        <span className="admin-pill">{t(ROLE_LABELS[settings.role])}</span>
      </div>
      <DataTable caption={t("Akses menu per pengguna")} revision={person.userId}
        columns={[t("Menu"), t("Pengaturan"), t("Akses saat ini")]}>
        {settings.menus.map((menu) => <tr key={menu.menuKey}>
          <th scope="row">{t(menu.label)}</th>
          <td>{menu.locked ? t("Wajib") :
            <select className="text-field" aria-label={t("Akses menu untuk {0}", { 0: t(menu.label) })}
              aria-busy={busy === menu.menuKey} disabled={Boolean(busy)}
              value={menu.override === null ? "default" : menu.override ? "allow" : "deny"}
              onChange={(event) => void update(menu, event.target.value)}>
              <option value="default">{t("Ikuti peran ({0})", { 0: t(menu.roleEnabled ? "Aktif" : "Nonaktif") })}</option>
              <option value="allow">{t("Izinkan")}</option>
              <option value="deny">{t("Tolak")}</option>
            </select>}
          </td>
          <td><span className="admin-pill">{t(menu.enabled ? "Aktif" : "Nonaktif")}</span></td>
        </tr>)}
      </DataTable>
    </>}
  </div>;
}
