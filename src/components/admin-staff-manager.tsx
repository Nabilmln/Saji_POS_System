"use client";

import { useLocale } from "@/components/locale-provider";
import { useNotice } from "@/components/ui/notice";
import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import { BriefcaseIcon, CheckCircleIcon, MagnifyingGlassIcon, ReceiptIcon, UsersIcon, XCircleIcon } from "@phosphor-icons/react";
import { adminApi, adminPage, AdminApiError, jsonRequest } from "@/lib/admin/client";
import { usePagination } from "@/lib/use-pagination";
import { PasswordInput, Pagination, Panel, Button, Alert, Input, LoadingState, Selection, Switch, Textarea } from "@/components/ui/controls";
import { DataTable, TableAction, TableActions } from "@/components/ui/data-table";
import { ConfirmDelete } from "@/components/ui/confirm-delete";
import { StatusBadge } from "@/components/ui/status-badge";
import { StaffAttendanceModal } from "@/components/staff-attendance-modal";
import { ROLE_LABELS, TEAM_ROLES, type StaffRole, type ToggleableRole } from "@/lib/rbac";

type StaffSummary = {
  staff: number;
  manager: number;
  cashier: number;
  active: number;
  inactive: number;
};

type Staff = {
  userId: string;
  email: string | null;
  displayName: string;
  phone: string | null;
  address: string | null;
  role: StaffRole;
  employmentStatus: "ACTIVE" | "ON_LEAVE" | "INACTIVE";
  isActive: boolean;
  createdAt: string;
};

function employmentLabel(status: Staff["employmentStatus"]) {
  if (status === "ON_LEAVE") return "Cuti";
  if (status === "INACTIVE") return "Nonaktif";
  return "Aktif";
}

function employmentChipClass(status: Staff["employmentStatus"]) {
  if (status === "ON_LEAVE") return "pending";
  if (status === "INACTIVE") return "inactive";
  return "active";
}

export function StaffManager() {
  const { t } = useLocale();
  const [staff, setStaff] = useState<Staff[]>([]);
  const [summary, setSummary] = useState<StaffSummary | null>(null);
  const { page, setPage, pageSize, setPageSize } = usePagination();
  const [hasNext, setHasNext] = useState(false);
  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [editing, setEditing] = useState<Staff | "new" | null>(null);
  const [attendanceUserId, setAttendanceUserId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<Staff | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [role, setRole] = useState<ToggleableRole>("STAFF");
  const [employmentStatus, setEmploymentStatus] = useState<"ACTIVE" | "ON_LEAVE" | "INACTIVE">("ACTIVE");
  const [grantAccess, setGrantAccess] = useState(true);
  const [password, setPassword] = useState("");
  const [credentials, setCredentials] = useState<{ email: string; password: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const setNotice = useNotice();
  const searchId = useId();
  const editorRef = useRef<HTMLDialogElement>(null);
  const editorTrigger = useRef<HTMLElement>(null);

  useEffect(() => {
    const dialog = editorRef.current;
    if (!dialog) return;
    if (editing || credentials) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [editing, credentials]);

  function closeEditor() {
    setEditing(null);
    setPassword("");
    setCredentials(null);
    setError("");
    editorTrigger.current?.focus();
  }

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
      if (statusFilter) params.set("status", statusFilter);
      const [result, summaryData] = await Promise.all([
        adminPage<Staff>(`/api/admin/staff?${params.toString()}`),
        adminApi<StaffSummary>("/api/admin/staff/summary"),
      ]);
      setStaff(result.items);
      setHasNext(result.hasNext);
      setSummary(summaryData);
      setError("");
    } catch {
      setError("Daftar pengguna belum dapat dimuat. Coba lagi.");
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, searchQuery, roleFilter, statusFilter]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  function begin(item: Staff | "new") {
    if (document.activeElement instanceof HTMLElement) editorTrigger.current = document.activeElement;
    setEditing(item);
    setPassword("");
    setCredentials(null);
    setError("");
    setName(item === "new" ? "" : item.displayName);
    setEmail(item === "new" ? "" : item.email ?? "");
    setPhone(item === "new" ? "" : item.phone ?? "");
    setAddress(item === "new" ? "" : item.address ?? "");
    setRole(item === "new" || item.role === "ADMIN" ? "STAFF" : item.role);
    setEmploymentStatus(item === "new" ? "ACTIVE" : item.employmentStatus);
    setGrantAccess(item === "new" ? true : item.isActive);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const nextPassword = password;
      await adminApi<Staff>(
        editing === "new" ? "/api/admin/staff" : `/api/admin/staff/${editing.userId}`,
        jsonRequest(
          editing === "new" ? "POST" : "PATCH",
          editing === "new"
            ? {
                email: email.trim(),
                ...(grantAccess ? { password: nextPassword } : {}),
                displayName: name.trim(),
                role,
                phone: phone.trim() || null,
                address: address.trim() || null,
                employmentStatus,
                isActive: grantAccess,
              }
            : {
                displayName: name.trim(),
                phone: phone.trim() || null,
                address: address.trim() || null,
                employmentStatus,
                ...(editing.role !== "ADMIN" ? { role } : {}),
              },
        ),
      );
      let passwordUpdated = false;
      if (editing !== "new" && editing.role !== "ADMIN" && nextPassword.length > 0) {
        await adminApi(`/api/admin/staff/${editing.userId}/password`, jsonRequest("POST", { password: nextPassword }));
        setCredentials({ email: editing.email ?? email, password: nextPassword });
        passwordUpdated = true;
      } else if (editing === "new" && grantAccess) {
        setCredentials({ email: email.trim(), password: nextPassword });
      }
      setNotice({
        text: editing === "new"
          ? grantAccess
            ? "Akun pengguna dibuat. Atur akses menu melalui halaman Akses Menu."
            : "Akun pengguna dibuat tanpa akses login sistem."
          : passwordUpdated
            ? "Profil dan kata sandi pengguna diperbarui. Pengguna harus masuk kembali."
            : "Profil pengguna diperbarui.",
        subject: name.trim(),
      });
      setEditing(null);
      setPassword("");
      await load();
    } catch (cause) {
      setError(
        cause instanceof AdminApiError && cause.code === "AUTH_CLEANUP_FAILED"
          ? "Pembuatan akun gagal dan perlu diperiksa oleh administrator Auth sebelum mencoba lagi."
          : cause instanceof AdminApiError
            ? cause.message
            : "Akun belum dapat disimpan. Periksa isian dan coba lagi.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function remove(item: Staff) {
    setBusy(true);
    setNotice("");
    setError("");
    try {
      await adminApi(`/api/admin/staff/${item.userId}`, { method: "DELETE" });
      setCredentials(null);
      setEditing(null);
      setPassword("");
      setNotice({ text: "Akun pengguna dihapus. Riwayat transaksi tetap tersimpan.", subject: item.displayName });
      if (page > 1 && staff.length === 1) setPage(page - 1);
      else await load();
    } finally {
      setBusy(false);
    }
  }

  const hasActiveFilters = Boolean(searchInput.trim() || roleFilter || statusFilter);
  const editedUser = editing !== null && editing !== "new" ? editing : null;

  function resetFilters() {
    setSearchInput("");
    setSearchQuery("");
    setRoleFilter("");
    setStatusFilter("");
    setPage(1);
  }

  return (
    <div className="admin-stack">
      {(editing || credentials) && <dialog
        ref={editorRef}
        className="app-dialog pos-dialog user-editor"
        aria-labelledby="user-editor-title"
        onCancel={(event) => {
          event.preventDefault();
          if (!busy) closeEditor();
        }}
      >
        {editing ? (
          <form className="admin-form" onSubmit={save}>
            <div className="admin-section-head">
              <h2 id="user-editor-title">{t(editing === "new" ? "Pengguna baru" : "Ubah profil pengguna")}</h2>
              <Button className="text-button" type="button" onClick={closeEditor}>{t("Tutup")}</Button>
            </div>
            {error && <Alert role="alert">{t(error)}</Alert>}
            <fieldset className="admin-form-grid credential-grid" disabled={busy} aria-label={t("Detail pengguna")}>
              <label className="admin-form-wide">
                {t("Nama lengkap")}
                <Input
                  required
                  maxLength={120}
                  placeholder={editedUser ? editedUser.displayName : undefined}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
              </label>
              <label className="admin-form-wide">
                {t("Email")}
                <Input type="email" required={editing === "new"} readOnly={editing !== "new"} maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} />
              </label>
              <label className="admin-form-wide">
                {t("Nomor Telepon")}
                <Input
                  type="tel"
                  maxLength={30}
                  placeholder={editedUser?.phone ?? undefined}
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                />
              </label>
              <label className="admin-form-wide">
                {t("Alamat")}
                <Textarea
                  rows={1}
                  maxLength={500}
                  placeholder={editedUser?.address ?? undefined}
                  value={address}
                  onChange={(event) => setAddress(event.target.value)}
                />
              </label>
              {(editing === "new" || editing.role !== "ADMIN") && (
                <div className="admin-form-wide">
                  <Selection
                    label="Peran"
                    kind="segments"
                    value={role}
                    onChange={(value) => setRole(value as ToggleableRole)}
                    options={TEAM_ROLES.map((value) => ({ value, label: t(ROLE_LABELS[value]) }))}
                  />
                </div>
              )}
              {editing !== "new" && (
                <div className="admin-form-wide">
                  <Selection
                    label="Status Karyawan"
                    kind="segments"
                    value={employmentStatus}
                    onChange={(value) => setEmploymentStatus(value as "ACTIVE" | "ON_LEAVE" | "INACTIVE")}
                    options={[
                      { value: "ACTIVE", label: t("Aktif") },
                      { value: "ON_LEAVE", label: t("Cuti") },
                      { value: "INACTIVE", label: t("Nonaktif") },
                    ]}
                  />
                </div>
              )}
              {editing !== "new" && editing.role !== "ADMIN" && (
                <label className="admin-form-wide">
                  {t("Kata sandi baru")}
                  <PasswordInput
                    autoComplete="new-password"
                    minLength={password.length > 0 ? 8 : undefined}
                    maxLength={128}
                    placeholder={t("Kosongkan jika tidak diubah")}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                  />
                </label>
              )}
              {editing === "new" && (
                <div className="admin-form-wide user-editor-switch-field">
                  <span className="user-editor-field-label">{t("Akses login sistem")}</span>
                  <Switch
                    label={t("Berikan akses login sistem")}
                    checked={grantAccess}
                    stateLabels={{ on: "Aktif", off: "Tanpa akses" }}
                    onChange={setGrantAccess}
                  />
                </div>
              )}
              {editing === "new" && grantAccess && (
                <label className="admin-form-wide">
                  {t("Kata sandi")}
                  <PasswordInput autoComplete="new-password" required minLength={8} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} />
                </label>
              )}
            </fieldset>
            <div className="admin-actions">
              <Button className="primary-button" disabled={busy}>{busy ? t("Menyimpan…") : t("Simpan pengguna")}</Button>
              <Button type="button" className="secondary-button" disabled={busy} onClick={closeEditor}>{t("Batal")}</Button>
            </div>
          </form>
        ) : credentials ? (
          <>
            <div className="detail-heading">
              <h2 id="user-editor-title">{t("Kredensial pengguna")}</h2>
              <Button className="text-button" onClick={closeEditor}>{t("Tutup")}</Button>
            </div>
            <div className="credential-preview">
              <label>{t("Email")}<Input readOnly value={credentials.email} /></label>
              <label>{t("Kata sandi")}<PasswordInput readOnly autoComplete="off" value={credentials.password} /></label>
              <p className="detail-note">{t("Salin dan bagikan secara pribadi. Kredensial ini hilang saat ditutup atau halaman dimuat ulang.")}</p>
            </div>
          </>
        ) : null}
      </dialog>}
      {attendanceUserId !== null && (
        <StaffAttendanceModal
          initialUserId={attendanceUserId}
          onClose={() => setAttendanceUserId(null)}
        />
      )}
      {summary && (
        <div className="staff-summary-grid" aria-label={t("Ringkasan pengguna")}>
          <article className="staff-summary-card">
            <div className="staff-summary-head">
              <span className="staff-summary-label">{t("Staf")}</span>
              <span className="staff-summary-icon" aria-hidden="true"><UsersIcon size={18} weight="fill" /></span>
            </div>
            <strong className="staff-summary-value">{summary.staff}</strong>
            <span className="staff-summary-meta">{t("Peran operasional")}</span>
          </article>
          <article className="staff-summary-card">
            <div className="staff-summary-head">
              <span className="staff-summary-label">{t("Manajer")}</span>
              <span className="staff-summary-icon" aria-hidden="true"><BriefcaseIcon size={18} weight="fill" /></span>
            </div>
            <strong className="staff-summary-value">{summary.manager}</strong>
            <span className="staff-summary-meta">{t("Peran manajerial")}</span>
          </article>
          <article className="staff-summary-card">
            <div className="staff-summary-head">
              <span className="staff-summary-label">{t("Kasir")}</span>
              <span className="staff-summary-icon" aria-hidden="true"><ReceiptIcon size={18} weight="fill" /></span>
            </div>
            <strong className="staff-summary-value">{summary.cashier}</strong>
            <span className="staff-summary-meta">{t("Peran transaksi")}</span>
          </article>
          <article className="staff-summary-card is-active">
            <div className="staff-summary-head">
              <span className="staff-summary-label">{t("Aktif")}</span>
              <span className="staff-summary-icon" aria-hidden="true"><CheckCircleIcon size={18} weight="fill" /></span>
            </div>
            <strong className="staff-summary-value">{summary.active}</strong>
            <span className="staff-summary-meta">{t("Akses sistem aktif")}</span>
          </article>
          <article className="staff-summary-card is-inactive">
            <div className="staff-summary-head">
              <span className="staff-summary-label">{t("Dicabut")}</span>
              <span className="staff-summary-icon" aria-hidden="true"><XCircleIcon size={18} weight="fill" /></span>
            </div>
            <strong className="staff-summary-value">{summary.inactive}</strong>
            <span className="staff-summary-meta">{t("Akses sistem dicabut")}</span>
          </article>
        </div>
      )}
      <Panel className="admin-panel">
        <div className="admin-section-head">
          <div>
            <h2>{t("Daftar pengguna")}</h2>
            <p className="muted">{t("Kelola profil karyawan, kontak, dan peran akses.")}</p>
          </div>
          <Button className="primary-button" disabled={busy} onClick={() => begin("new")}>
            {t("Tambah Pengguna")}
          </Button>
        </div>
        <div className={`staff-filter-bar${hasActiveFilters ? " has-reset" : ""}`} role="search" aria-label={t("Pencarian dan filter pengguna")}>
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
          <Selection
            label="Status akses"
            kind="dropdown"
            className="staff-filter-field staff-filter-select"
            value={statusFilter}
            onChange={(value) => { setStatusFilter(value); setPage(1); }}
            options={[
              { value: "", label: t("Semua status") },
              { value: "ACTIVE", label: t("Aktif") },
              { value: "REVOKED", label: t("Dicabut") },
            ]}
          />
          {hasActiveFilters && (
            <Button type="button" className="secondary-button staff-filter-reset" onClick={resetFilters}>
              {t("Reset filter")}
            </Button>
          )}
        </div>
        {error && !editing && <Alert role="alert">{t(error)}</Alert>}

        {loading ? (
          <LoadingState variant="table">{t("Memuat pengguna…")}</LoadingState>
        ) : staff.length ? (
          <DataTable
            className="staff-directory-table"
            revision={JSON.stringify(staff)}
            caption={t("Daftar pengguna")}
            columns={[t("No."), t("Nama"), t("Email"), t("Telepon"), t("Alamat"), t("Peran"), t("Status Karyawan"), t("Akses Sistem"), t("Absensi"), t("Tindakan")]}
          >
            {staff.map((item, index) => (
              <tr key={item.userId}>
                <td>{(page - 1) * pageSize + index + 1}</td>
                <th scope="row">{item.displayName}</th>
                <td>{item.email ?? "—"}</td>
                <td>{item.phone ?? "—"}</td>
                <td>{item.address ?? "—"}</td>
                <td>
                  <span className="admin-pill">{t(ROLE_LABELS[item.role])}</span>
                </td>
                <td>
                  <span className={`status-chip ${employmentChipClass(item.employmentStatus)}`}>{t(employmentLabel(item.employmentStatus))}</span>
                </td>
                <td>
                  <StatusBadge status={item.isActive ? "ACTIVE" : "INACTIVE"}>{t(item.isActive ? "Aktif" : "Dicabut")}</StatusBadge>
                </td>
                <td>
                  {item.role !== "ADMIN" ? (
                    <TableAction action="attendance" disabled={busy} onClick={() => setAttendanceUserId(item.userId)} />
                  ) : (
                    <span className="muted">—</span>
                  )}
                </td>
                <td>
                  <TableActions>
                    <TableAction action="edit" disabled={busy} onClick={() => begin(item)} />
                    {item.role !== "ADMIN" && (
                      <TableAction action="delete" disabled={busy} onClick={() => setDeleting(item)} />
                    )}
                  </TableActions>
                  {item.role === "ADMIN" && <span className="protected-label">{t("Pemilik eksklusif")}</span>}
                </td>
              </tr>
            ))}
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
        <Pagination pageSize={pageSize} onPageSizeChange={setPageSize} page={page} hasNext={hasNext} onChange={setPage} disabled={busy || loading} />
      </Panel>

      {deleting && <ConfirmDelete name={deleting.displayName} description={t("Akun ini dihapus dari daftar dan tidak dapat masuk lagi. Riwayat transaksi tetap tersimpan.")} onClose={() => setDeleting(null)} onConfirm={() => remove(deleting)} />}
    </div>
  );
}
