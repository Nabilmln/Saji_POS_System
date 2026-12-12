"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useLocale } from "@/components/locale-provider";
import { ATTENDANCE_STATUS_LABELS } from "@/lib/admin/attendance";
import { adminApi, jsonRequest } from "@/lib/admin/client";
import { ROLE_LABELS, type StaffRole } from "@/lib/rbac";
import { formatDate, restaurantDate } from "@/lib/time";
import { Alert, Button, Input, LoadingState, Panel, Selection } from "@/components/ui/controls";
import { DataTable, TableDateTime } from "@/components/ui/data-table";
import { DatePicker } from "@/components/ui/date-picker";
import { useNotice } from "@/components/ui/notice";

type AttendanceStatus = keyof typeof ATTENDANCE_STATUS_LABELS;
type AttendanceRecord = {
  id: string;
  shiftDate: string;
  clockInAt: string | null;
  clockOutAt: string | null;
  status: AttendanceStatus;
  notes: string | null;
};

type MemberAttendance = {
  userId: string;
  displayName: string;
  role: StaffRole;
  clockIns: number;
  clockOuts: number;
  absentDays: number;
  canRecord: boolean;
  records: AttendanceRecord[];
};

export function AdminAttendance() {
  const { t, locale } = useLocale();
  const setNotice = useNotice();
  const today = restaurantDate(new Date());
  const [month, setMonth] = useState(today.slice(0, 7));
  const [monthInput, setMonthInput] = useState(month);
  const [team, setTeam] = useState<MemberAttendance[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const [date, setDate] = useState("");
  const [status, setStatus] = useState("ABSENT");
  const [notes, setNotes] = useState("");
  const number = new Intl.NumberFormat(locale === "id" ? "id-ID" : "en-GB");

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      setTeam(await adminApi<MemberAttendance[]>(`/api/admin/attendance?month=${encodeURIComponent(month)}`));
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [month]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const selected = team.find((member) => member.userId === selectedId);
  function selectMember(userId: string) {
    setSelectedId(userId);
    setDate("");
    setNotes("");
    setSaveError("");
  }

  async function record(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    if (date.slice(0, 7) !== month || date > today) {
      setSaveError("Pilih tanggal pada bulan laporan hingga hari ini.");
      return;
    }
    setSaving(true);
    setSaveError("");
    try {
      await adminApi("/api/admin/attendance", jsonRequest("POST", { userId: selected.userId, shiftDate: date, status, notes }));
      setNotes("");
      setNotice({ text: "Catatan absensi disimpan.", subject: selected.displayName });
      await load();
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Catatan absensi belum dapat disimpan.");
    } finally {
      setSaving(false);
    }
  }

  return <div className="admin-stack">
    <Panel className="admin-panel">
      <div className="admin-section-head">
        <div>
          <h2>{t("Ringkasan absensi bulanan")}</h2>
          <p className="muted">{t("Ketidakhadiran dihitung dari hari yang tercatat tidak hadir.")}</p>
        </div>
        <Button className="secondary-button" disabled={loading || saving} onClick={() => void load()}>
          {t("Muat Ulang")}
        </Button>
      </div>
      <form className="report-filters" onSubmit={(event) => {
        event.preventDefault();
        if (monthInput === month) return;
        setLoading(true);
        setMonth(monthInput);
        selectMember("");
      }}>
        <label className="field-label">{t("Bulan laporan")}
          <Input type="month" required pattern="[0-9]{4}-(0[1-9]|1[0-2])" value={monthInput}
            max={today.slice(0, 7)} disabled={loading || saving} onChange={(event) => setMonthInput(event.target.value)} />
        </label>
        <Button type="submit" disabled={loading || saving || month === monthInput}>{t("Tampilkan laporan")}</Button>
      </form>
      {loadError && <Alert>{t("Daftar absensi karyawan belum dapat dimuat.")}</Alert>}
      {loading ? <LoadingState variant="table">{t("Memuat absensi…")}</LoadingState> :
        !loadError && (team.length ? <DataTable caption={t("Ringkasan absensi bulanan")}
          revision={month} columns={[t("No."), t("Nama"), t("Peran"), t("Jumlah masuk"), t("Jumlah keluar"), t("Hari tidak hadir"), t("Tindakan")]}>
          {team.map((member, index) => <tr key={member.userId}>
            <td>{index + 1}</td>
            <th scope="row">{member.displayName}</th>
            <td>{t(ROLE_LABELS[member.role])}</td>
            <td>{number.format(member.clockIns)}</td>
            <td>{number.format(member.clockOuts)}</td>
            <td>{number.format(member.absentDays)}</td>
            <td><Button className="secondary-button" aria-pressed={selectedId === member.userId} disabled={saving}
              aria-label={t("Lihat absensi {0}", { 0: member.displayName })}
              onClick={() => selectMember(member.userId)}>{t("Lihat detail")}</Button></td>
          </tr>)}
        </DataTable> : <p className="empty-state">{t("Belum ada data absensi.")}</p>)}
    </Panel>
    {!loading && !loadError && selected && <Panel className="admin-panel">
      <div className="admin-section-head">
        <h2>{t("Riwayat absensi {0}", { 0: selected.displayName })}</h2>
        <Button type="button" className="text-button" onClick={() => selectMember("")}>{t("Tutup")}</Button>
      </div>
      {selected.records.length ? <DataTable caption={t("Riwayat absensi karyawan")} revision={JSON.stringify(selected.records)}
        columns={[t("No."), t("Tanggal"), t("Waktu Masuk"), t("Waktu Keluar"), t("Status"), t("Catatan")]}>
        {selected.records.map((entry, index) => <tr key={entry.id}>
          <td>{index + 1}</td>
          <th scope="row"><time dateTime={entry.shiftDate}>{formatDate(entry.shiftDate, locale)}</time></th>
          <td>{entry.clockInAt ? <TableDateTime value={entry.clockInAt} locale={locale} /> : "—"}</td>
          <td>{entry.clockOutAt ? <TableDateTime value={entry.clockOutAt} locale={locale} /> : "—"}</td>
          <td>{t(ATTENDANCE_STATUS_LABELS[entry.status])}</td>
          <td>{entry.notes || "—"}</td>
        </tr>)}
      </DataTable> : <p className="empty-state">{t("Belum ada catatan untuk bulan ini.")}</p>}
      {selected.canRecord && <form className="admin-form" onSubmit={record}>
        <h3>{t("Catat ketidakhadiran")}</h3>
        {saveError && <Alert>{t(saveError)}</Alert>}
        <fieldset className="admin-form-grid" disabled={saving}>
          <DatePicker label="Tanggal" required value={date} onChange={setDate} disabled={saving} />
          <Selection label="Status" kind="dropdown" value={status} onChange={setStatus} disabled={saving}
            options={["ABSENT", "LEAVE"].map((value) => ({ value, label: t(ATTENDANCE_STATUS_LABELS[value as AttendanceStatus]) }))} />
          <label className="admin-form-wide">{t("Catatan")}<Input maxLength={300} value={notes} onChange={(event) => setNotes(event.target.value)} /></label>
        </fieldset>
        <Button type="submit" disabled={saving}>{t(saving ? "Menyimpan…" : "Simpan catatan")}</Button>
      </form>}
    </Panel>}
  </div>;
}
