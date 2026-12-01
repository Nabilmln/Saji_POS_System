"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale } from "@/components/locale-provider";
import { adminApi } from "@/lib/admin/client";
import { formatDate } from "@/lib/time";
import { Alert, Button, LoadingState, Panel } from "@/components/ui/controls";
import { DataTable } from "@/components/ui/data-table";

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

export function AdminAttendance() {
  const { t, locale } = useLocale();
  const [rows, setRows] = useState<AttendanceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminApi<AttendanceRow[]>("/api/admin/attendance");
      setRows(data);
      setError("");
    } catch {
      setError("Daftar absensi karyawan belum dapat dimuat.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  return (
    <div className="admin-stack">
      <Panel className="admin-panel">
        <div className="admin-section-head">
          <div>
            <h2>{t("Absensi Karyawan")}</h2>
            <p className="muted">{t("Pantau riwayat kehadiran shift staf dan manajer.")}</p>
          </div>
          <Button className="secondary-button" disabled={loading} onClick={() => void load()}>
            {t("Muat Ulang")}
          </Button>
        </div>
        {error && <Alert role="alert">{t(error)}</Alert>}
        {loading ? (
          <LoadingState variant="table">{t("Memuat absensi…")}</LoadingState>
        ) : rows.length ? (
          <DataTable
            revision={JSON.stringify(rows)}
            caption={t("Riwayat absensi karyawan")}
            columns={[t("Nama"), t("Peran"), t("Tanggal"), t("Masuk"), t("Keluar"), t("Status"), t("Catatan")]}
          >
            {rows.map((row) => (
              <tr key={row.id}>
                <th scope="row">{row.displayName}</th>
                <td>{t(row.role === "MANAGER" ? "Manajer" : row.role === "ADMIN" ? "Admin" : "Kasir")}</td>
                <td>{row.shiftDate}</td>
                <td className="date-cell">{formatDate(row.clockInAt, locale)}</td>
                <td className="date-cell">{row.clockOutAt ? formatDate(row.clockOutAt, locale) : "—"}</td>
                <td>{row.status}</td>
                <td>{row.notes ?? "—"}</td>
              </tr>
            ))}
          </DataTable>
        ) : (
          <p className="empty-state">{t("Belum ada data absensi.")}</p>
        )}
      </Panel>
    </div>
  );
}
