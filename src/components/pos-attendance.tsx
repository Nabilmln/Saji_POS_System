"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale } from "@/components/locale-provider";
import { useNotice } from "@/components/ui/notice";
import { adminApi, jsonRequest } from "@/lib/admin/client";
import { formatDate, formatDateTime } from "@/lib/time";
import { Alert, Button, Input, LoadingState, Panel } from "@/components/ui/controls";

type TodayAttendance = {
  shiftDate: string;
  record: {
    id: string;
    clockInAt: string | null;
    clockOutAt: string | null;
    status: string;
    notes: string | null;
  } | null;
};

export function PosAttendance() {
  const { t, locale } = useLocale();
  const setNotice = useNotice();
  const [data, setData] = useState<TodayAttendance | null>(null);
  const [notes, setNotes] = useState("");
  const [employeeName, setEmployeeName] = useState("");
  const [employeeNotes, setEmployeeNotes] = useState("");
  const [employeeError, setEmployeeError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi<TodayAttendance>("/api/staff/attendance");
      setData(res);
      setError("");
    } catch {
      setError("Status absensi hari ini belum dapat dimuat.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const isClockedIn = Boolean(data?.record && !data.record.clockOutAt);
  const isCompleted = Boolean(data?.record?.clockOutAt);

  async function submit(action: "CLOCK_IN" | "CLOCK_OUT") {
    setBusy(true);
    setError("");
    try {
      await adminApi(
        "/api/staff/attendance",
        jsonRequest("POST", { action, ...(notes.trim() ? { notes: notes.trim() } : {}) }),
      );
      setNotes("");
      await load();
      setNotice({ text: action === "CLOCK_IN" ? "Clock-In berhasil dicatat." : "Clock-Out berhasil dicatat." });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Gagal mencatat absensi.");
    } finally {
      setBusy(false);
    }
  }

  async function submitEmployee(action: "CLOCK_IN" | "CLOCK_OUT") {
    const name = employeeName.trim();
    if (!name) {
      setEmployeeError("Masukkan nama karyawan terlebih dahulu.");
      return;
    }
    setBusy(true);
    setEmployeeError("");
    try {
      await adminApi(
        "/api/staff/attendance",
        jsonRequest("POST", {
          action,
          employeeName: name,
          ...(employeeNotes.trim() ? { notes: employeeNotes.trim() } : {}),
        }),
      );
      setEmployeeName("");
      setEmployeeNotes("");
      await load();
      setNotice({
        text: action === "CLOCK_IN" ? "Clock-In berhasil dicatat." : "Clock-Out berhasil dicatat.",
        subject: name,
      });
    } catch (cause) {
      setEmployeeError(cause instanceof Error ? cause.message : "Gagal mencatat absensi.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="admin-stack">
      <Panel className="admin-panel">
        <div className="admin-section-head">
          <div>
            <h2>{t("Input Absensi Karyawan")}</h2>
            <p className="muted">{t("Masukkan nama karyawan untuk mencatat jam masuk atau keluar (verifikasi OTP akan ditambahkan nanti).")}</p>
          </div>
        </div>
        {employeeError && <Alert role="alert">{t(employeeError)}</Alert>}
        <div className="admin-form">
          <div className="admin-form-grid">
            <label>
              {t("Nama karyawan")}
              <Input
                maxLength={120}
                placeholder={t("Contoh: Budi")}
                disabled={busy}
                value={employeeName}
                onChange={(e) => setEmployeeName(e.target.value)}
              />
            </label>
            <label>
              {t("Catatan Shift (Opsional)")}
              <Input
                maxLength={300}
                disabled={busy}
                value={employeeNotes}
                onChange={(e) => setEmployeeNotes(e.target.value)}
              />
            </label>
          </div>
          <div className="admin-actions">
            <Button type="button" className="primary-button" disabled={busy} onClick={() => void submitEmployee("CLOCK_IN")}>
              {busy ? t("Menyimpan…") : t("Catat masuk")}
            </Button>
            <Button type="button" className="secondary-button" disabled={busy} onClick={() => void submitEmployee("CLOCK_OUT")}>
              {busy ? t("Menyimpan…") : t("Catat keluar")}
            </Button>
          </div>
        </div>
      </Panel>

      <Panel className="admin-panel">
        <div className="admin-section-head">
          <div>
            <h2>{t("Absensi Shift")}</h2>
            <p className="muted">{t("Catat waktu masuk dan selesai kerja Anda pada shift hari ini.")}</p>
          </div>
          {data && <span className="admin-pill">{t(isClockedIn ? "Sedang bekerja" : isCompleted ? "Shift selesai" : "Belum mulai shift")}</span>}
        </div>
        {error && <Alert role="alert">{t(error)}</Alert>}
        {loading ? (
          <LoadingState variant="table">{t("Memuat status absensi…")}</LoadingState>
        ) : data ? (
          <div className="admin-form">
            <div className="admin-form-grid">
              <div>
                <p className="muted">{t("Tanggal Shift")}</p>
                <strong>{formatDate(data.shiftDate, locale)}</strong>
              </div>
              <div>
                <p className="muted">{t("Waktu Masuk")}</p>
                <strong>{data.record?.clockInAt ? formatDateTime(data.record.clockInAt, locale) : "—"}</strong>
              </div>
              <div>
                <p className="muted">{t("Waktu Keluar")}</p>
                <strong>{data.record?.clockOutAt ? formatDateTime(data.record.clockOutAt, locale) : "—"}</strong>
              </div>
            </div>
            {!isCompleted && (
              <label>
                {t("Catatan Shift (Opsional)")}
                <Input maxLength={300} value={notes} onChange={(e) => setNotes(e.target.value)} />
              </label>
            )}
            <div className="admin-actions">
              {!data.record && (
                <Button className="primary-button" disabled={busy} onClick={() => void submit("CLOCK_IN")}>
                  {busy ? t("Menyimpan…") : t("Catat masuk")}
                </Button>
              )}
              {isClockedIn && (
                <Button className="primary-button" disabled={busy} onClick={() => void submit("CLOCK_OUT")}>
                  {busy ? t("Menyimpan…") : t("Catat keluar")}
                </Button>
              )}
              {isCompleted && <p className="muted">{t("Absensi shift hari ini telah selesai.")}</p>}
            </div>
          </div>
        ) : null}
      </Panel>
    </div>
  );
}
