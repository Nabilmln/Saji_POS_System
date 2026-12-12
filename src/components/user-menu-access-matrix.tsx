"use client";

import { useCallback, useEffect, useId, useState } from "react";
import { MagnifyingGlassIcon } from "@phosphor-icons/react";
import { useLocale } from "@/components/locale-provider";
import { useConfirmation } from "@/components/ui/confirmation";
import { Alert, Button, Input, LoadingState, Pagination, Panel, Selection, Switch } from "@/components/ui/controls";
import { DataTable } from "@/components/ui/data-table";
import { statusNotice, useNotice } from "@/components/ui/notice";
import { adminApi, adminPage, AdminApiError, jsonRequest } from "@/lib/admin/client";
import type { MenuAccessPerson, UserMenuSettings } from "@/lib/admin/user-menu-access";
import { MENU_DEFINITIONS, ROLE_LABELS } from "@/lib/rbac";
import { usePagination } from "@/lib/use-pagination";

type MenuSetting = UserMenuSettings["menus"][number];

export function UserMenuAccessMatrix() {
  const { t } = useLocale();
  const setNotice = useNotice();
  const confirm = useConfirmation();
  const searchId = useId();
  const [people, setPeople] = useState<MenuAccessPerson[]>([]);
  const { page, setPage, pageSize, setPageSize } = usePagination();
  const [hasNext, setHasNext] = useState(false);
  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const trimmed = searchInput.trim();
      setSearchQuery((current) => {
        if (current !== trimmed) setPage(1);
        return trimmed;
      });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput, setPage]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
      if (searchQuery) params.set("search", searchQuery);
      if (roleFilter) params.set("role", roleFilter);
      const result = await adminPage<MenuAccessPerson>(`/api/admin/menu-access/people?${params.toString()}`);
      setPeople(result.items);
      setHasNext(result.hasNext);
      setError("");
    } catch {
      setError("Pengaturan akses menu belum dapat dimuat.");
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, searchQuery, roleFilter]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function toggleMenu(person: MenuAccessPerson, setting: MenuSetting, next: boolean) {
    if (person.role === "ADMIN") return;
    const key = `${person.userId}:${setting.menuKey}`;
    setBusyKey(key);
    setError("");
    try {
      const overrideValue = next === setting.roleEnabled ? null : next;
      const saved = await adminApi<{ override: boolean | null; enabled: boolean }>(
        `/api/admin/menu-access/people/${person.userId}`,
        jsonRequest("PATCH", { role: person.role, menuKey: setting.menuKey, enabled: overrideValue }),
      );
      setPeople((current) =>
        current.map((entry) =>
          entry.userId !== person.userId
            ? entry
            : {
                ...entry,
                menus: entry.menus.map((menu) =>
                  menu.menuKey !== setting.menuKey
                    ? menu
                    : { ...menu, override: saved.override, enabled: saved.enabled },
                ),
              },
        ),
      );
      setNotice({ text: "Akses menu diperbarui.", subject: person.displayName });
    } catch (cause) {
      setError(
        cause instanceof AdminApiError && cause.code === "STAFF_ROLE_CHANGED"
          ? "Peran pengguna telah berubah. Muat ulang pengaturan akses."
          : cause instanceof Error
            ? cause.message
            : "Gagal memperbarui akses menu.",
      );
    } finally {
      setBusyKey("");
    }
  }

  async function toggleSystemAccess(person: MenuAccessPerson) {
    if (person.role === "ADMIN") return;
    if (!await confirm({
      title: person.isActive ? "Nonaktifkan akses pengguna?" : "Aktifkan akses pengguna?",
      subject: person.displayName,
      description: person.isActive
        ? "Pengguna tidak dapat masuk selama akun ini nonaktif."
        : "Pengguna dapat masuk kembali menggunakan akun ini.",
      confirmLabel: person.isActive ? "Nonaktifkan" : "Aktifkan",
    })) return;
    const key = `${person.userId}:system`;
    setBusyKey(key);
    setError("");
    try {
      await adminApi(`/api/admin/staff/${person.userId}`, jsonRequest("PATCH", { isActive: !person.isActive }));
      setPeople((current) =>
        current.map((entry) =>
          entry.userId === person.userId ? { ...entry, isActive: !entry.isActive } : entry,
        ),
      );
      setNotice(statusNotice(person.displayName, person.isActive ? "Nonaktif" : "Aktif"));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Akses pengguna belum dapat diperbarui. Coba lagi.");
    } finally {
      setBusyKey("");
    }
  }

  const hasActiveFilters = Boolean(searchInput.trim() || roleFilter);

  function resetFilters() {
    setSearchInput("");
    setSearchQuery("");
    setRoleFilter("");
    setPage(1);
  }

  const columns = [
    t("No."),
    t("Pengguna"),
    t("Akses Sistem"),
    ...MENU_DEFINITIONS.map((menu) => t(menu.label)),
  ];

  return (
    <div className="admin-stack">
      <Panel className="admin-panel">
        <div className="admin-section-head">
          <div>
            <h2>{t("Matriks Akses Menu")}</h2>
            <p className="muted">{t("Kelola akses login dan menu aktif untuk setiap pengguna sesuai perannya.")}</p>
          </div>
        </div>

        <div className={`staff-filter-bar access-filter-bar${hasActiveFilters ? " has-reset" : ""}`} role="search" aria-label={t("Pencarian dan filter pengguna")}>
          <div className="staff-filter-field staff-filter-search">
            <label htmlFor={searchId}>{t("Cari pengguna")}</label>
            <div className="staff-search-wrap">
              <MagnifyingGlassIcon size={16} className="staff-search-icon" aria-hidden="true" />
              <Input
                id={searchId}
                type="search"
                className="text-field staff-search-input"
                placeholder={t("Cari nama, email, atau telepon…")}
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
              />
            </div>
          </div>
          <Selection
            label="Filter peran"
            kind="dropdown"
            className="staff-filter-field staff-filter-select"
            value={roleFilter}
            onChange={(value) => { setRoleFilter(value); setPage(1); }}
            options={[
              { value: "", label: t("Semua peran") },
              { value: "ADMIN", label: t(ROLE_LABELS.ADMIN) },
              { value: "MANAGER", label: t(ROLE_LABELS.MANAGER) },
              { value: "CASHIER", label: t(ROLE_LABELS.CASHIER) },
              { value: "STAFF", label: t(ROLE_LABELS.STAFF) },
            ]}
          />
          {hasActiveFilters && (
            <Button type="button" className="secondary-button staff-filter-reset" onClick={resetFilters}>
              {t("Reset filter")}
            </Button>
          )}
        </div>

        {error && <Alert role="alert">{t(error)}</Alert>}

        {loading ? (
          <LoadingState variant="table">{t("Memuat akses menu…")}</LoadingState>
        ) : people.length ? (
          <DataTable
            className="individual-matrix"
            revision={JSON.stringify(people)}
            caption={t("Matriks akses menu")}
            columns={columns}
          >
            {people.map((person, index) => {
              const menuMap = new Map(person.menus.map((entry) => [entry.menuKey, entry]));
              return (
                <tr key={person.userId}>
                  <td>{(page - 1) * pageSize + index + 1}</td>
                  <th scope="row">
                    <div className="access-user-cell">
                      <strong>{person.displayName}</strong>
                      <div className="access-user-meta">
                        <span className="admin-pill">{t(ROLE_LABELS[person.role])}</span>
                        {person.email && <small className="muted">{person.email}</small>}
                      </div>
                    </div>
                  </th>
                  <td>
                    {person.role === "ADMIN" ? (
                      <span className="admin-pill enabled">{t("Akses penuh")}</span>
                    ) : (
                      <div className="access-toggle-cell">
                        <Switch
                          label={t("Akses sistem untuk {0}", { 0: person.displayName })}
                          checked={person.isActive}
                          disabled={Boolean(busyKey)}
                          showStateLabel={false}
                          onChange={() => void toggleSystemAccess(person)}
                        />
                      </div>
                    )}
                  </td>
                  {MENU_DEFINITIONS.map((menu) => {
                    if (person.role === "ADMIN") {
                      return (
                        <td key={menu.key}>
                          <span className="admin-pill enabled">{t("Penuh")}</span>
                        </td>
                      );
                    }
                    const setting = menuMap.get(menu.key);
                    if (!setting) {
                      return (
                        <td key={menu.key}>
                          <span className="muted">—</span>
                        </td>
                      );
                    }
                    return (
                      <td key={menu.key}>
                        <div className="access-toggle-cell">
                          <Switch
                            label={t("Akses {0} untuk {1}", { 0: t(menu.label), 1: person.displayName })}
                            checked={setting.enabled}
                            disabled={!person.isActive || Boolean(busyKey)}
                            showStateLabel={false}
                            onChange={(next) => void toggleMenu(person, setting, next)}
                          />
                        </div>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </DataTable>
        ) : (
          <div className="empty-state">
            <p>{t(hasActiveFilters ? "Tidak ada pengguna yang sesuai dengan pencarian atau filter." : "Tidak ada pengguna pada halaman ini.")}</p>
            {hasActiveFilters && (
              <Button type="button" className="secondary-button" onClick={resetFilters}>
                {t("Reset filter")}
              </Button>
            )}
          </div>
        )}
        <Pagination pageSize={pageSize} onPageSizeChange={setPageSize} page={page} hasNext={hasNext} onChange={setPage} disabled={Boolean(busyKey) || loading} />
      </Panel>
    </div>
  );
}
