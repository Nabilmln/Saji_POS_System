"use client";

import { useLocale } from "@/components/locale-provider";
import { useNotice, statusNotice } from "@/components/ui/notice";
import { useConfirmation } from "@/components/ui/confirmation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { BriefcaseIcon, CheckCircleIcon, ReceiptIcon, UsersIcon, XCircleIcon } from "@phosphor-icons/react";
import { adminApi, adminPage, AdminApiError, jsonRequest } from "@/lib/admin/client";
import { usePagination } from "@/lib/use-pagination";
import { formatDate } from "@/lib/time";
import { PasswordInput, Pagination, Panel, Button, Alert, Input, LoadingState, Selection, Switch, Textarea } from "@/components/ui/controls";
import { DataTable, TableAction, TableActions } from "@/components/ui/data-table";
import { ConfirmDelete } from "@/components/ui/confirm-delete";
import { StatusBadge } from "@/components/ui/status-badge";
import { IndividualMenuAccess, type SelectedAccessUser } from "@/components/individual-menu-access";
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

export function StaffManager() {
  const { t, locale } = useLocale();
  const [staff, setStaff] = useState<Staff[]>([]);
  const [summary, setSummary] = useState<StaffSummary | null>(null);
  const { page, setPage, pageSize, setPageSize } = usePagination();
  const [hasNext, setHasNext] = useState(false);
  const [editing, setEditing] = useState<Staff | "new" | null>(null);
  const [accessUser, setAccessUser] = useState<SelectedAccessUser | null>(null);
  const [attendanceUserId, setAttendanceUserId] = useState<string | null>(null);
  const [passwordEditing, setPasswordEditing] = useState(false);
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
  const confirm = useConfirmation();
  const editorRef = useRef<HTMLDialogElement>(null);
  const editorTrigger = useRef<HTMLElement>(null);

  useEffect(() => {
    const dialog = editorRef.current;
    if (!dialog) return;
    if (editing || (credentials && !accessUser)) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [editing, credentials, accessUser]);

  function closeEditor() {
    setEditing(null);
    setPassword("");
    setCredentials(null);
    setError("");
    editorTrigger.current?.focus();
  }

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [result, summaryData] = await Promise.all([
        adminPage<Staff>(`/api/admin/staff?page=${page}&pageSize=${pageSize}`),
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
  }, [page, pageSize]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  function begin(item: Staff | "new", resetPassword = false) {
    if (document.activeElement instanceof HTMLElement) editorTrigger.current = document.activeElement;
    setAccessUser(null);
    setEditing(item);
    setPasswordEditing(resetPassword);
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
      if (passwordEditing && editing !== "new") {
        await adminApi(`/api/admin/staff/${editing.userId}/password`, jsonRequest("POST", { password }));
        setCredentials({ email, password });
        setNotice({ text: "Kata sandi pengguna diperbarui. Pengguna harus masuk kembali.", subject: name });
      } else {
        const savedUser = await adminApi<Staff>(
          editing === "new" ? "/api/admin/staff" : `/api/admin/staff/${editing.userId}`,
          jsonRequest(
            editing === "new" ? "POST" : "PATCH",
            editing === "new"
              ? {
                  email: email.trim(),
                  ...(grantAccess ? { password } : {}),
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
        if (editing === "new" && grantAccess) {
          setCredentials({ email: email.trim(), password });
          setAccessUser({ userId: savedUser.userId, displayName: savedUser.displayName, role: savedUser.role as ToggleableRole, isActive: true });
        }
        setNotice({
          text: editing === "new"
            ? grantAccess
              ? "Akun pengguna dibuat. Lanjutkan memilih akses menu untuk akun ini."
              : "Akun pengguna dibuat tanpa akses login sistem."
            : "Profil pengguna diperbarui.",
          subject: name.trim(),
        });
      }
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

  async function toggle(item: Staff) {
    if (!await confirm({
      title: item.isActive ? "Nonaktifkan akses pengguna?" : "Aktifkan akses pengguna?",
      subject: item.displayName,
      description: item.isActive
        ? "Pengguna tidak dapat masuk selama akun ini nonaktif."
        : "Pengguna dapat masuk kembali menggunakan akun ini.",
      confirmLabel: item.isActive ? "Nonaktifkan" : "Aktifkan",
    })) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await adminApi(`/api/admin/staff/${item.userId}`, jsonRequest("PATCH", { isActive: !item.isActive }));
      setAccessUser((current) => current && current.userId === item.userId ? { ...current, isActive: !item.isActive } : current);
      await load();
      setNotice(statusNotice(item.displayName, item.isActive ? "Nonaktif" : "Aktif"));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Akses pengguna belum dapat diperbarui. Coba lagi.");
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

  return (
    <div className="admin-stack">
      {(editing || (credentials && !accessUser)) && <dialog
        ref={editorRef}
        className="app-dialog pos-dialog access-modal user-editor"
        aria-labelledby="user-editor-title"
        onCancel={(event) => {
          event.preventDefault();
          if (!busy) closeEditor();
        }}
      >
        {editing ? (
          <form className="admin-form" onSubmit={save}>
            <div className="admin-section-head">
              <h2 id="user-editor-title">{t(passwordEditing ? "Atur kata sandi" : editing === "new" ? "Pengguna baru" : "Ubah profil pengguna")}</h2>
              <Button className="text-button" type="button" onClick={closeEditor}>{t("Tutup")}</Button>
            </div>
            {error && <Alert role="alert">{t(error)}</Alert>}
            <fieldset className="admin-form-grid credential-grid" disabled={busy} aria-label={t("Detail pengguna")}>
              {!passwordEditing && (
                <label className="admin-form-wide">
                  {t("Nama lengkap")}
                  <Input required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} />
                </label>
              )}
              <label className="admin-form-wide">
                {t("Email")}
                <Input type="email" required={editing === "new"} readOnly={editing !== "new"} maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} />
              </label>
              {!passwordEditing && (
                <>
                  <label className="admin-form-wide">
                    {t("Nomor Telepon")}
                    <Input type="tel" maxLength={30} value={phone} onChange={(event) => setPhone(event.target.value)} />
                  </label>
                  <label className="admin-form-wide">
                    {t("Alamat")}
                    <Textarea rows={2} maxLength={500} value={address} onChange={(event) => setAddress(event.target.value)} />
                  </label>
                  {(editing === "new" || editing.role !== "ADMIN") && (
                    <div className="admin-form-wide">
                      <Selection
                        label="Peran"
                        kind="dropdown"
                        value={role}
                        onChange={(value) => setRole(value as ToggleableRole)}
                        options={TEAM_ROLES.map((value) => ({ value, label: t(ROLE_LABELS[value]) }))}
                      />
                    </div>
                  )}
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
                </>
              )}
              {editing === "new" && (
                <div className="admin-form-wide">
                  <Switch
                    label={t("Berikan akses login sistem")}
                    checked={grantAccess}
                    stateLabels={{ on: "Aktif", off: "Tanpa akses" }}
                    onChange={setGrantAccess}
                  />
                </div>
              )}
              {((editing === "new" && grantAccess) || passwordEditing) && (
                <label className="admin-form-wide">
                  {t(passwordEditing ? "Kata sandi baru" : "Kata sandi")}
                  <PasswordInput autoComplete="new-password" required minLength={8} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} />
                </label>
              )}
            </fieldset>
            <div className="admin-actions">
              <Button className="primary-button" disabled={busy}>{busy ? t("Menyimpan…") : t(passwordEditing ? "Simpan kata sandi" : "Simpan pengguna")}</Button>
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
      {accessUser && (
        <IndividualMenuAccess
          user={accessUser}
          initialCredentials={credentials}
          busy={busy}
          onToggleSystemAccess={async () => {
            const target = staff.find((entry) => entry.userId === accessUser.userId);
            if (target) await toggle(target);
          }}
          onClose={() => { setAccessUser(null); setCredentials(null); }}
        />
      )}
      {attendanceUserId !== null && (
        <StaffAttendanceModal
          initialUserId={attendanceUserId}
          onClose={() => setAttendanceUserId(null)}
        />
      )}
      {summary && (
        <div className="staff-summary-grid" aria-label={t("Ringkasan pengguna")}>
          <div className="staff-summary-card">
            <div className="staff-summary-head"><UsersIcon size={16} weight="fill" className="staff-summary-icon" aria-hidden="true" /><span>{t("Staf")}</span></div>
            <strong>{summary.staff}</strong>
          </div>
          <div className="staff-summary-card">
            <div className="staff-summary-head"><BriefcaseIcon size={16} weight="fill" className="staff-summary-icon" aria-hidden="true" /><span>{t("Manajer")}</span></div>
            <strong>{summary.manager}</strong>
          </div>
          <div className="staff-summary-card">
            <div className="staff-summary-head"><ReceiptIcon size={16} weight="fill" className="staff-summary-icon" aria-hidden="true" /><span>{t("Kasir")}</span></div>
            <strong>{summary.cashier}</strong>
          </div>
          <div className="staff-summary-card is-active">
            <div className="staff-summary-head"><CheckCircleIcon size={16} weight="fill" className="staff-summary-icon" aria-hidden="true" /><span>{t("Aktif")}</span></div>
            <strong>{summary.active}</strong>
          </div>
          <div className="staff-summary-card is-inactive">
            <div className="staff-summary-head"><XCircleIcon size={16} weight="fill" className="staff-summary-icon" aria-hidden="true" /><span>{t("Nonaktif")}</span></div>
            <strong>{summary.inactive}</strong>
          </div>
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
        {error && !editing && <Alert role="alert">{t(error)}</Alert>}

        {loading ? (
          <LoadingState variant="table">{t("Memuat pengguna…")}</LoadingState>
        ) : staff.length ? (
          <DataTable
            className="staff-directory-table"
            revision={JSON.stringify(staff)}
            caption={t("Daftar pengguna")}
            columns={[t("No."), t("Nama"), t("Email"), t("Telepon"), t("Alamat"), t("Peran"), t("Status Karyawan"), t("Akses Sistem"), t("Dibuat"), t("Tindakan")]}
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
                  <span className="admin-pill">{t(employmentLabel(item.employmentStatus))}</span>
                </td>
                <td>
                  <StatusBadge status={item.isActive ? "ACTIVE" : "INACTIVE"} />
                </td>
                <td>{formatDate(item.createdAt, locale)}</td>
                <td>
                  <TableActions>
                    <TableAction action="edit" disabled={busy} onClick={() => begin(item)} />
                    {item.role !== "ADMIN" && (
                      <>
                        <TableAction action="access" disabled={busy} onClick={() => { setEditing(null); setCredentials(null); setAccessUser({ userId: item.userId, displayName: item.displayName, role: item.role as ToggleableRole, isActive: item.isActive }); }} />
                        <TableAction action="attendance" disabled={busy} onClick={() => setAttendanceUserId(item.userId)} />
                        <TableAction action="password" disabled={busy} onClick={() => begin(item, true)} />
                        <TableAction action="delete" disabled={busy} onClick={() => setDeleting(item)} />
                      </>
                    )}
                  </TableActions>
                  {item.role === "ADMIN" && <span className="protected-label">{t("Pemilik eksklusif")}</span>}
                </td>
              </tr>
            ))}
          </DataTable>
        ) : (
          <p className="empty-state">{t("Tidak ada pengguna pada halaman ini.")}</p>
        )}
        <Pagination pageSize={pageSize} onPageSizeChange={setPageSize} page={page} hasNext={hasNext} onChange={setPage} disabled={busy || loading} />
      </Panel>

      {deleting && <ConfirmDelete name={deleting.displayName} description={t("Akun ini dihapus dari daftar dan tidak dapat masuk lagi. Riwayat transaksi tetap tersimpan.")} onClose={() => setDeleting(null)} onConfirm={() => remove(deleting)} />}
    </div>
  );
}
