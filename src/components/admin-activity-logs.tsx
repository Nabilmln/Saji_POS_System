"use client";

import { useCallback, useEffect, useId, useState } from "react";
import { MagnifyingGlassIcon } from "@phosphor-icons/react";
import { useLocale } from "@/components/locale-provider";
import { adminPage } from "@/lib/admin/client";
import {
  formatActionLabel,
  formatActivitySummary,
  formatActorDisplay,
  formatEntityLabel,
  type ActivityLogItem,
} from "@/lib/admin/activity-log-format";
import { usePagination } from "@/lib/use-pagination";
import { Alert, Button, Input, LoadingState, Pagination, Panel } from "@/components/ui/controls";
import { DataTable, TableDateTime } from "@/components/ui/data-table";

export function AdminActivityLogs() {
  const { t, locale } = useLocale();
  const searchId = useId();
  const [logs, setLogs] = useState<ActivityLogItem[]>([]);
  const { page, setPage, pageSize, setPageSize } = usePagination();
  const [hasNext, setHasNext] = useState(false);
  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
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
      const result = await adminPage<ActivityLogItem>(`/api/admin/activity-logs?${params.toString()}`);
      setLogs(result.items);
      setHasNext(result.hasNext);
      setError("");
    } catch {
      setError("Log aktivitas belum dapat dimuat.");
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, searchQuery]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const hasSearch = Boolean(searchInput.trim());

  function resetSearch() {
    setSearchInput("");
    setSearchQuery("");
    setPage(1);
  }

  return (
    <div className="admin-stack">
      <Panel className="admin-panel">
        <div className="admin-section-head">
          <div>
            <h2>{t("Log Aktivitas")}</h2>
            <p className="muted">{t("Pantau riwayat aktivitas operasional dan perubahan data secara ringkas.")}</p>
          </div>
          <Button className="secondary-button" disabled={loading} onClick={() => void load()}>
            {t("Muat Ulang")}
          </Button>
        </div>

        <div className={`staff-filter-bar logs-filter-bar${hasSearch ? " has-reset" : ""}`} role="search" aria-label={t("Pencarian log aktivitas")}>
          <div className="staff-filter-field staff-filter-search">
            <label htmlFor={searchId}>{t("Cari aktivitas")}</label>
            <div className="staff-search-wrap">
              <MagnifyingGlassIcon size={16} className="staff-search-icon" aria-hidden="true" />
              <Input
                id={searchId}
                type="search"
                className="text-field staff-search-input"
                placeholder={t("Cari nama pengguna, email, aktivitas, atau keterangan…")}
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
              />
            </div>
          </div>
          {hasSearch && (
            <Button type="button" className="secondary-button staff-filter-reset" onClick={resetSearch}>
              {t("Reset filter")}
            </Button>
          )}
        </div>

        {error && <Alert role="alert">{t(error)}</Alert>}
        {loading ? (
          <LoadingState variant="table">{t("Memuat log aktivitas…")}</LoadingState>
        ) : logs.length ? (
          <DataTable
            className="activity-log-table"
            revision={JSON.stringify(logs)}
            caption={t("Daftar log aktivitas")}
            columns={[t("No."), t("Pengguna"), t("Tanggal & Waktu"), t("Kategori"), t("Detail Aktivitas")]}
          >
            {logs.map((row, index) => {
              const actor = formatActorDisplay(row, t);
              const summary = formatActivitySummary(row, t, locale);
              return (
                <tr key={row.id}>
                  <td>{(page - 1) * pageSize + index + 1}</td>
                  <th scope="row">
                    <div className="activity-actor-cell">
                      <strong>{actor.primary}</strong>
                      {actor.secondary && <small className="muted">{actor.secondary}</small>}
                    </div>
                  </th>
                  <td className="date-cell">
                    <TableDateTime value={row.createdAt} locale={locale} />
                  </td>
                  <td>
                    <span className="admin-pill">{formatEntityLabel(row.entityType, t)}</span>
                  </td>
                  <td>
                    <div className="activity-detail-cell">
                      <strong>{formatActionLabel(row.action, t)}</strong>
                      {summary !== "—" && <span className="muted">{summary}</span>}
                    </div>
                  </td>
                </tr>
              );
            })}
          </DataTable>
        ) : (
          <div className="empty-state">
            <p>{t(hasSearch ? "Tidak ada aktivitas yang sesuai dengan pencarian." : "Belum ada log aktivitas.")}</p>
            {hasSearch && (
              <Button type="button" className="secondary-button" onClick={resetSearch}>
                {t("Reset filter")}
              </Button>
            )}
          </div>
        )}
        <Pagination pageSize={pageSize} onPageSizeChange={setPageSize} page={page} hasNext={hasNext} onChange={setPage} disabled={loading} />
      </Panel>
    </div>
  );
}
