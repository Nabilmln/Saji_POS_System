"use client";

import { useLocale } from "@/components/locale-provider";
import { useNotice, statusNotice } from "@/components/ui/notice";
import { useConfirmation } from "@/components/ui/confirmation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { adminApi, adminPage, AdminApiError, jsonRequest } from "@/lib/admin/client";
import { usePagination } from "@/lib/use-pagination";
import { formatDate } from "@/lib/time";
import { PasswordInput, Pagination, Panel, Button, Alert, Input, LoadingState } from "@/components/ui/controls";
import { DataTable, TableAction, TableActions } from "@/components/ui/data-table";
import { ConfirmDelete } from "@/components/ui/confirm-delete";
import { StatusBadge } from "@/components/ui/status-badge";
import { DetailPane } from "@/components/app-shells";

type Staff = {
  userId: string;
  email: string | null;
  displayName: string;
  phone: string | null;
  address: string | null;
  role: "ADMIN" | "CASHIER";
  employmentStatus: "ACTIVE" | "ON_LEAVE" | "INACTIVE";
  isActive: boolean;
  createdAt: string;
};

type AttendanceRow = {
  id: string;
  userId: string;
  displayName: string;
  role: string;
  shiftDate: string;
  clockInAt: string;
  clockOutAt: string | null;
  status: string;
  notes: string | null;
};

export function StaffManager() {
  const { t, locale } = useLocale();
  const [staff, setStaff] = useState<Staff[]>([]);
  const { page, setPage, pageSize, setPageSize } = usePagination();
  const [hasNext, setHasNext] = useState(false);
  const [editing, setEditing] = useState<Staff | "new" | null>(null);
  const [passwordEditing, setPasswordEditing] = useState(false);
  const [deleting, setDeleting] = useState<Staff | null>(null);
  const [tab, setTab] = useState<"users" | "attendance">("users");
  const [attendance, setAttendance] = useState<AttendanceRow[]>([]);
  const [attendanceLoading, setAttendanceLoading] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [role, setRole] = useState<"CASHIER" | "ADMIN">("CASHIER");
  const [employmentStatus, setEmploymentStatus] = useState<"ACTIVE" | "ON_LEAVE" | "INACTIVE">("ACTIVE");
  const [password, setPassword] = useState("");
  const [credentials, setCredentials] = useState<{ email: string; password: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const setNotice = useNotice();
  const confirm = useConfirmation();
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await adminPage<Staff>(`/api/admin/staff?page=${page}&pageSize=${pageSize}`);
      setStaff(result.items); setHasNext(result.hasNext); setError("");
    } catch { setError("Daftar staf belum dapat dimuat. Coba lagi."); }
    finally { setLoading(false); }
  }, [page, pageSize]);
  useEffect(() => { const timer = window.setTimeout(() => void load(), 0); return () => window.clearTimeout(timer); }, [load]);

  const loadAttendance = useCallback(async () => {
    setAttendanceLoading(true);
    try {
      const rows = await adminApi<AttendanceRow[]>("/api/admin/attendance");
      setAttendance(rows);
    } catch {
      setError("Daftar absensi belum dapat dimuat.");
    } finally {
      setAttendanceLoading(false);
    }
  }, []);

  useEffect(() => {
    if (tab !== "attendance") return;
    const timer = window.setTimeout(() => void loadAttendance(), 0);
    return () => window.clearTimeout(timer);
  }, [tab, loadAttendance]);

  function begin(item: Staff | "new", resetPassword = false) {
    setEditing(item); setPasswordEditing(resetPassword); setPassword(""); setCredentials(null); setError("");
    setName(item === "new" ? "" : item.displayName);
    setEmail(item === "new" ? "" : item.email ?? "");
    setPhone(item === "new" ? "" : item.phone ?? "");
    setAddress(item === "new" ? "" : item.address ?? "");
    setRole(item === "new" ? "CASHIER" : item.role);
    setEmploymentStatus(item === "new" ? "ACTIVE" : item.employmentStatus);
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!editing) return;
    setBusy(true); setError(""); setNotice("");
    try {
      if (passwordEditing && editing !== "new") {
        await adminApi(`/api/admin/staff/${editing.userId}/password`, jsonRequest("POST", { password }));
        setCredentials({ email, password }); setNotice({ text: "Kata sandi kasir diperbarui. Kasir harus masuk kembali.", subject: name });
      } else {
        await adminApi(editing === "new" ? "/api/admin/staff" : `/api/admin/staff/${editing.userId}`,
          jsonRequest(editing === "new" ? "POST" : "PATCH", editing === "new"
            ? {
                email: email.trim(),
                password,
                displayName: name.trim(),
                role,
                phone: phone.trim() || null,
                address: address.trim() || null,
                employmentStatus,
              }
            : {
                displayName: name.trim(),
                phone: phone.trim() || null,
                address: address.trim() || null,
                employmentStatus,
                ...(editing.role !== "ADMIN" ? { role } : {}),
              }));
        if (editing === "new") setCredentials({ email: email.trim(), password });
        setNotice({ text: editing === "new" ? "Akun Kasir dibuat. Bagikan email dan kata sandi secara pribadi kepada kasir." : "Nama staf diperbarui.", subject: name.trim() });
      }
      setEditing(null); setPassword(""); await load();
    } catch (cause) { setError(cause instanceof AdminApiError && cause.code === "AUTH_CLEANUP_FAILED" ? "Pembuatan akun gagal dan perlu diperiksa oleh administrator Auth sebelum mencoba lagi." : cause instanceof AdminApiError ? cause.message : "Akun belum dapat disimpan. Periksa isian dan coba lagi."); }
    finally { setBusy(false); }
  }
  async function toggle(item: Staff) {
    if (!await confirm({ title: item.isActive ? "Nonaktifkan akses kasir?" : "Aktifkan akses kasir?", subject: item.displayName, description: item.isActive ? "Kasir tidak dapat mengakses ruang kasir selama akun ini nonaktif." : "Kasir dapat masuk kembali menggunakan akun ini.", confirmLabel: item.isActive ? "Nonaktifkan" : "Aktifkan" })) return;
    setBusy(true); setError(""); setNotice("");
    try { await adminApi(`/api/admin/staff/${item.userId}`, jsonRequest("PATCH", { isActive: !item.isActive })); await load(); setNotice(statusNotice(item.displayName, item.isActive ? "Nonaktif" : "Aktif")); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Akses staf belum dapat diperbarui. Coba lagi."); }
    finally { setBusy(false); }
  }
  async function remove(item: Staff) {
    setBusy(true); setNotice(""); setError("");
    try {
      await adminApi(`/api/admin/staff/${item.userId}`, { method: "DELETE" });
      setCredentials(null); setEditing(null); setPassword(""); setNotice({ text: "Akun kasir dihapus. Riwayat transaksi tetap tersimpan.", subject: item.displayName });
      if (page > 1 && staff.length === 1) setPage(page - 1); else await load();
    } finally { setBusy(false); }
  }
  return <div className="admin-stack">
    <Panel className="admin-panel">
      <div className="admin-section-head">
        <div>
          <h2>{t("Manajemen Pengguna")}</h2>
          <p className="muted">{t("Kelola profil karyawan, peran akses, dan absensi harian.")}</p>
        </div>
        <div className="admin-actions">
          <Button className={tab === "users" ? "primary-button" : "secondary-button"} onClick={() => setTab("users")}>{t("Pengguna")}</Button>
          <Button className={tab === "attendance" ? "primary-button" : "secondary-button"} onClick={() => setTab("attendance")}>{t("Absensi")}</Button>
          {tab === "users" && <Button className="primary-button" disabled={busy} onClick={() => begin("new")}>{t("Tambah Pengguna")}</Button>}
        </div>
      </div>
      {error && !editing && <Alert role="alert">{t(error)}</Alert>}

      {tab === "users" ? (
        <>
          {loading ? <LoadingState variant="table">{t("Memuat pengguna…")}</LoadingState> : staff.length ? <DataTable revision={JSON.stringify(staff)} caption={t("Daftar pengguna")} columns={[t("Nama"), t("Email"), t("Telepon"), t("Peran"), t("Status"), t("Dibuat"), t("Tindakan")]}>{staff.map((item) => <tr key={item.userId}>
            <th scope="row">{item.displayName}</th><td>{item.email ?? t("Email tidak tersedia")}</td><td>{item.phone ?? "—"}</td><td>{t(item.role === "ADMIN" ? "Admin" : "Kasir")}</td><td><StatusBadge status={item.isActive ? "ACTIVE" : "INACTIVE"} /></td><td className="date-cell">{formatDate(item.createdAt, locale)}</td>
            <td><TableActions><TableAction action="rename" disabled={busy} onClick={() => begin(item)} />{item.role === "CASHIER" && <><TableAction action="password" disabled={busy} onClick={() => begin(item, true)} /><TableAction action={item.isActive ? "deactivate" : "activate"} disabled={busy} onClick={() => void toggle(item)} /><TableAction action="delete" disabled={busy} onClick={() => setDeleting(item)} /></>}</TableActions>{item.role === "ADMIN" && <span className="protected-label">{t("Pemilik eksklusif")}</span>}</td>
          </tr>)}</DataTable> : <p className="empty-state">{t("Tidak ada pengguna pada halaman ini.")}</p>}
          <Pagination pageSize={pageSize} onPageSizeChange={setPageSize} page={page} hasNext={hasNext} onChange={setPage} disabled={busy || loading} />
        </>
      ) : (
        attendanceLoading ? <LoadingState variant="table">{t("Memuat absensi…")}</LoadingState> : attendance.length ? <DataTable revision={JSON.stringify(attendance)} caption={t("Riwayat absensi")} columns={[t("Nama"), t("Peran"), t("Tanggal"), t("Masuk"), t("Keluar"), t("Status")]}>{attendance.map((row) => <tr key={row.id}>
          <th scope="row">{row.displayName}</th><td>{t(row.role === "ADMIN" ? "Admin" : "Kasir")}</td><td>{row.shiftDate}</td><td className="date-cell">{formatDate(row.clockInAt, locale)}</td><td className="date-cell">{row.clockOutAt ? formatDate(row.clockOutAt, locale) : "—"}</td><td>{row.status}</td>
        </tr>)}</DataTable> : <p className="empty-state">{t("Belum ada data absensi.")}</p>
      )}
    </Panel>

    <DetailPane revision={editing ? (editing === "new" ? `new:${passwordEditing}` : `${editing.userId}:${passwordEditing}`) : credentials ? credentials.email : String(staff.length)}>
      {editing ? (
        <form className="admin-form" onSubmit={save}>
          <div className="admin-section-head">
            <h3>{t(passwordEditing ? "Atur kata sandi kasir" : editing === "new" ? "Kasir baru" : "Ubah nama staf")}</h3>
            <Button className="text-button" type="button" onClick={() => { setEditing(null); setPassword(""); }}>{t("Tutup")}</Button>
          </div>
          {error && <Alert role="alert">{t(error)}</Alert>}
          <fieldset className="admin-form-grid credential-grid" disabled={busy} aria-label={t("Detail pengguna")}>
            {!passwordEditing && <label>{t("Nama lengkap")}<Input required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} /></label>}
            <label>{t("Email")}<Input type="email" required readOnly={editing !== "new"} maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} /></label>
            {!passwordEditing && (
              <>
                <label>{t("Nomor Telepon")}<Input type="tel" maxLength={30} value={phone} onChange={(event) => setPhone(event.target.value)} /></label>
                <label>{t("Alamat")}<Input maxLength={500} value={address} onChange={(event) => setAddress(event.target.value)} /></label>
                <label>{t("Peran")}
                  <select className="ui-input" value={role} disabled={editing !== "new" && editing.role === "ADMIN"} onChange={(event) => setRole(event.target.value as "CASHIER" | "ADMIN")}>
                    <option value="CASHIER">{t("Kasir")}</option>
                    <option value="ADMIN">{t("Admin")}</option>
                  </select>
                </label>
                <label>{t("Status Karyawan")}
                  <select className="ui-input" value={employmentStatus} onChange={(event) => setEmploymentStatus(event.target.value as "ACTIVE" | "ON_LEAVE" | "INACTIVE")}>
                    <option value="ACTIVE">{t("Aktif")}</option>
                    <option value="ON_LEAVE">{t("Cuti")}</option>
                    <option value="INACTIVE">{t("Nonaktif")}</option>
                  </select>
                </label>
              </>
            )}
            {(editing === "new" || passwordEditing) && <label>{t(passwordEditing ? "Kata sandi baru" : "Kata sandi")}<PasswordInput autoComplete="new-password" required minLength={8} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} /></label>}
          </fieldset>
          <div className="admin-actions">
            <Button className="primary-button" disabled={busy}>{busy ? t("Menyimpan…") : t(passwordEditing ? "Simpan kata sandi" : "Simpan staf")}</Button>
            <Button type="button" className="secondary-button" disabled={busy} onClick={() => { setEditing(null); setPassword(""); }}>{t("Batal")}</Button>
          </div>
        </form>
      ) : credentials ? (
        <>
          <div className="detail-heading">
            <h2>{t("Kredensial kasir")}</h2>
            <Button className="text-button" onClick={() => setCredentials(null)}>{t("Tutup")}</Button>
          </div>
          <div className="credential-preview">
            <label>{t("Email")}<Input readOnly value={credentials.email} /></label>
            <label>{t("Kata sandi kasir")}<PasswordInput readOnly autoComplete="off" value={credentials.password} /></label>
            <p className="detail-note">{t("Salin dan bagikan secara pribadi. Kredensial ini hilang saat ditutup atau halaman dimuat ulang.")}</p>
          </div>
        </>
      ) : (
        <>
          <div className="detail-heading">
            <h2>{t("Akses tim")}</h2>
          </div>
          <p className="muted">{t("Pemilik mengelola akun kasir untuk restoran ini.")}</p>
          <div className="detail-stat"><span>{t("Akun pada halaman ini")}</span><strong>{staff.length}</strong></div>
          {/* <p className="detail-note">{t("Email dapat dilihat. Kata sandi lama tidak dapat dibaca; atur kata sandi baru jika kasir lupa.")}</p> */}
        </>
      )}
    </DetailPane>
    {deleting && <ConfirmDelete name={deleting.displayName} description={t("Akun ini dihapus dari daftar dan tidak dapat masuk lagi. Riwayat transaksi tetap tersimpan.")} onClose={() => setDeleting(null)} onConfirm={() => remove(deleting)} />}
  </div>;
}
