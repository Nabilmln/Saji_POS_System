"use client";

import { DatePicker } from "@/components/ui/date-picker";
import { useLocale } from "@/components/locale-provider";
import { useCallback, useState } from "react";
import { CalendarCheckIcon, CoffeeIcon, ForkKnifeIcon, ReceiptIcon, XIcon } from "@phosphor-icons/react";
import { DetailPane, HeaderAction } from "@/components/app-shells";
import { SyncStatus } from "@/components/ui/sync-status";
import { usePolling } from "@/lib/use-polling";
import { ReceiptPreview } from "@/components/pos-receipt";
import { Pagination, Panel, Button, Alert, LoadingState } from "@/components/ui/controls";
import { DataTable, TableDateTime, TableAction, TableActions } from "@/components/ui/data-table";
import { usePagination } from "@/lib/use-pagination";
import { adminApi, adminPage, AdminApiError } from "@/lib/admin/client";

type Transaction = {
  id: string;
  tableNumber: string;
  method: "CASH";
  grandTotalIdr: string;
  cashReceivedIdr: string;
  changeIdr: string;
  paidAt: string;
};

type TransactionSummary = {
  totalSalesIdr: string;
  transactionCount: number;
  todaySalesIdr: string;
  todayTransactionCount: number;
  foodQty: number;
  beverageQty: number;
  totalQty: number;
};

export function PosTransactions({ initialReceiptId = "" }: { initialReceiptId?: string }) {
  const { t, money, locale } = useLocale();
  const [hasNext, setHasNext] = useState(false);
  const [receiptId, setReceiptId] = useState(initialReceiptId);
  const [rows, setRows] = useState<Transaction[]>([]);
  const [summary, setSummary] = useState<TransactionSummary | null>(null);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const { page, setPage, pageSize, setPageSize } = usePagination();
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [syncedAt, setSyncedAt] = useState<Date | null>(null);
  const [syncFailed, setSyncFailed] = useState(false);
  const number = new Intl.NumberFormat(locale === "id" ? "id-ID" : "en-US");

  const refresh = useCallback(async () => {
    if (from && to && from > to) {
      setRows([]);
      setSummary(null);
      setError("Tanggal awal tidak boleh melewati tanggal akhir.");
      setLoaded(true);
      return;
    }
    if (from && to && Date.parse(to) - Date.parse(from) > 366 * 86_400_000) {
      setRows([]);
      setSummary(null);
      setError("Pilih rentang tanggal yang valid, maksimal 366 hari.");
      setLoaded(true);
      return;
    }
    const pageQuery = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
    const summaryQuery = new URLSearchParams();
    if (from) {
      pageQuery.set("from", from);
      summaryQuery.set("from", from);
    }
    if (to) {
      pageQuery.set("to", to);
      summaryQuery.set("to", to);
    }
    const summaryPath = summaryQuery.size ? `/api/staff/payments/summary?${summaryQuery}` : "/api/staff/payments/summary";
    try {
      const [result, summaryData] = await Promise.all([
        adminPage<Transaction>(`/api/staff/payments?${pageQuery}`),
        adminApi<TransactionSummary>(summaryPath),
      ]);
      setRows(result.items);
      setHasNext(result.hasNext);
      setSummary(summaryData);
      setError("");
      setSyncedAt(new Date());
      setSyncFailed(false);
    } catch (cause) {
      setRows([]);
      setSummary(null);
      setError(
        cause instanceof AdminApiError && cause.code === "VALIDATION_ERROR"
          ? "Pilih rentang tanggal yang valid, maksimal 366 hari."
          : "Riwayat transaksi belum dapat dimuat. Periksa koneksi lalu coba lagi.",
      );
      setSyncFailed(true);
    } finally {
      setLoaded(true);
    }
  }, [from, to, page, pageSize]);

  usePolling(refresh);

  return (
    <div className="admin-stack">
      <HeaderAction>
        <SyncStatus syncedAt={syncedAt} syncFailed={syncFailed} />
        <Button className="secondary-button header-action-button" onClick={() => void refresh()}>{t("Segarkan")}</Button>
      </HeaderAction>
      {summary && (
        <div className="transaction-summary-wrap">
          <div className="transaction-summary-grid" aria-label={t("Ringkasan transaksi")}>
            <article className="staff-summary-card transaction-summary-card">
              <div className="staff-summary-head">
                <span className="staff-summary-label">{t("Makanan Terjual")}</span>
                <span className="staff-summary-icon" aria-hidden="true"><ForkKnifeIcon size={17} weight="fill" /></span>
              </div>
              <strong className="staff-summary-value">{number.format(summary.foodQty)}</strong>
              <span className="staff-summary-meta">{t("Total porsi / item makanan")}</span>
            </article>
            <article className="staff-summary-card transaction-summary-card">
              <div className="staff-summary-head">
                <span className="staff-summary-label">{t("Minuman Terjual")}</span>
                <span className="staff-summary-icon" aria-hidden="true"><CoffeeIcon size={17} weight="fill" /></span>
              </div>
              <strong className="staff-summary-value">{number.format(summary.beverageQty)}</strong>
              <span className="staff-summary-meta">{t("Total gelas / item minuman")}</span>
            </article>
            <article className="staff-summary-card transaction-summary-card">
              <div className="staff-summary-head">
                <span className="staff-summary-label">{t("Penjualan Hari Ini")}</span>
                <span className="staff-summary-icon" aria-hidden="true"><CalendarCheckIcon size={17} weight="fill" /></span>
              </div>
              <strong className="staff-summary-value">{money(summary.todaySalesIdr)}</strong>
              <span className="staff-summary-meta">{t("{0} transaksi hari ini", { 0: number.format(summary.todayTransactionCount) })}</span>
            </article>
            <article className="staff-summary-card transaction-summary-card is-active">
              <div className="staff-summary-head">
                <span className="staff-summary-label">{t("Total Penjualan")}</span>
                <span className="staff-summary-icon" aria-hidden="true"><ReceiptIcon size={17} weight="fill" /></span>
              </div>
              <strong className="staff-summary-value">{money(summary.totalSalesIdr)}</strong>
              <span className="staff-summary-meta">{t("{0} transaksi lunas", { 0: number.format(summary.transactionCount) })}</span>
            </article>
          </div>
        </div>
      )}
      <Panel className="admin-panel">
        <div className="admin-section-head transaction-toolbar">
          <div className="transaction-toolbar-head">
            <h2>{t("Riwayat pembayaran")}</h2>
          </div>
          <div className="transaction-toolbar-dates">
            <DatePicker label="Dari tanggal" value={from} onChange={(value) => { setFrom(value); setPage(1); }} disableTyping />
            <DatePicker label="Sampai tanggal" value={to} onChange={(value) => { setTo(value); setPage(1); }} disableTyping />
            {(from || to) && (
              <Button
                type="button"
                className="secondary-button transaction-clear-dates"
                onClick={() => {
                  setFrom("");
                  setTo("");
                  setPage(1);
                }}
              >
                <XIcon size={14} weight="bold" aria-hidden="true" />
                {t("Kosongkan")}
              </Button>
            )}
          </div>
        </div>
        {error && <Alert className="inline-alert" role="alert">{t(error)}</Alert>}
        {!loaded ? (
          <LoadingState variant="table">{t("Memuat transaksi…")}</LoadingState>
        ) : rows.length ? (
          <DataTable revision={JSON.stringify(rows)} caption={t("Daftar transaksi")} columns={[t("No."), t("Transaksi"), t("Meja"), t("Waktu"), t("Total"), t("Metode"), t("Tindakan")]}>
            {rows.map((row, index) => (
              <tr key={row.id}>
                <td>{(page - 1) * pageSize + index + 1}</td>
                <th scope="row">{row.id.slice(0, 8)}</th>
                <td>{row.tableNumber}</td>
                <td className="date-cell"><TableDateTime value={row.paidAt} locale={locale} /></td>
                <td className="money-cell">{money(row.grandTotalIdr)}</td>
                <td>{t("Tunai")}</td>
                <td>
                  <TableActions>
                    <TableAction action="receipt" aria-pressed={receiptId === row.id} onClick={() => setReceiptId(row.id)} />
                  </TableActions>
                </td>
              </tr>
            ))}
          </DataTable>
        ) : (
          <p className="empty-state">{t("Belum ada transaksi lunas pada rentang ini.")}</p>
        )}
        <Pagination pageSize={pageSize} onPageSizeChange={setPageSize} page={page} hasNext={hasNext} onChange={setPage} />
      </Panel>
      {receiptId && (
        <DetailPane revision={receiptId}>
          <ReceiptPreview key={receiptId} paymentId={receiptId} onClose={() => setReceiptId("")} />
        </DetailPane>
      )}
    </div>
  );
}
