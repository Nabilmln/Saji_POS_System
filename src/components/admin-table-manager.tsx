"use client";

import { Text, useLocale } from "@/components/locale-provider";
import { useNotice, statusNotice } from "@/components/ui/notice";

import { StatusBadge } from "@/components/ui/status-badge";
import { DownloadSimpleIcon, QrCodeIcon, XIcon } from "@phosphor-icons/react";
import { TableCard } from "@/components/ui/table-card";
import { TableAction } from "@/components/ui/table-actions";
import { Section } from "@/components/ui/section";

import { Alert, Button, Input, EmptyState, Pagination, LoadingState, Switch } from "@/components/ui/controls";
import { ConfirmDelete } from "@/components/ui/confirm-delete";
import { usePagination } from "@/lib/use-pagination";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Brand } from "@/components/ui/brand";
import Image from "next/image";
import QRCode from "qrcode";
import { adminApi, AdminApiError, jsonRequest } from "@/lib/admin/client";

type Table = { id: string; tableNumber: string; status: "AVAILABLE" | "OCCUPIED" | "RESERVED"; isActive: boolean; orderUrl: string };

export function TableManager() {
  const { t } = useLocale();
  const [tables, setTables] = useState<Table[]>([]);
  const { page, setPage, pageSize, setPageSize } = usePagination();
  const [deleting, setDeleting] = useState<Table | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const setNotice = useNotice();
  const [fields, setFields] = useState<Record<string, string[]>>({});
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [number, setNumber] = useState("");
  const [preview, setPreview] = useState<Table | null>(null);
  const [qrSvg, setQrSvg] = useState("");
  const [revision, setRevision] = useState(0);
  const editorRef = useRef<HTMLDialogElement>(null);
  const qrRef = useRef<HTMLDialogElement>(null);
  const reload = () => setRevision((value) => value + 1);

  useEffect(() => {
    const dialog = editorRef.current;
    if (!dialog) return;
    if (editing) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [editing]);

  useEffect(() => {
    const dialog = qrRef.current;
    if (!dialog) return;
    if (preview) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [preview]);

  useEffect(() => {
    let active = true;
    adminApi<Table[]>("/api/admin/tables")
      .then((data) => { if (active) { setTables(data); setLoading(false); setError(""); } })
      .catch((cause: Error) => { if (active) { setError(cause.message); setLoading(false); } });
    return () => { active = false; };
  }, [revision]);

  useEffect(() => {
    if (!preview) return;
    let active = true;
    const url = new URL(preview.orderUrl, window.location.origin);
    QRCode.toString(url.href, { type: "svg", errorCorrectionLevel: "M", margin: 3, width: 320, color: { dark: "#17212b", light: "#ffffff" } })
      .then((svg) => { if (active) setQrSvg(svg); })
      .catch(() => { if (active) setError("QR tidak dapat dibuat. Coba lagi."); });
    return () => { active = false; };
  }, [preview]);

  function begin(table?: Table) {
    setEditing(table?.id ?? "new");
    setNumber(table?.tableNumber ?? "");
    setPreview(null);
    setError("");
    setFields({});
    setNotice("");
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setNotice(""); setFields({});
    try {
      await adminApi<Table>(editing === "new" ? "/api/admin/tables" : `/api/admin/tables/${editing}`,
        jsonRequest(editing === "new" ? "POST" : "PATCH", { tableNumber: number.trim() }));
      setEditing(null); setNotice({ text: "Meja berhasil disimpan.", subject: <Text value={`Meja ${number.trim()}`} /> }); reload();
    } catch (cause) {
      setError((cause as Error).message);
      if (cause instanceof AdminApiError) setFields(cause.fields ?? {});
    } finally { setBusy(false); }
  }

  async function toggle(table: Table) {
    const nextActive = !table.isActive;
    setTables((current) => current.map((t) => t.id === table.id ? { ...t, isActive: nextActive } : t));
    setBusy(true); setError(""); setNotice("");
    try {
      await adminApi<Table>(`/api/admin/tables/${table.id}`, jsonRequest("PATCH", { isActive: nextActive }));
      setNotice(statusNotice(<Text value={`Meja ${table.tableNumber}`} />, nextActive ? "Aktif" : "Nonaktif")); reload();
      if (preview?.id === table.id && !nextActive) setPreview(null);
    } catch (cause) {
      setError((cause as Error).message);
      setNotice({ text: "Status {0} belum dapat diperbarui.", values: { 0: <Text value={`Meja ${table.tableNumber}`} /> }, tone: "error" });
      reload();
    } finally { setBusy(false); }
  }

  function openQr(table: Table) {
    setEditing(null);
    setQrSvg("");
    setPreview(table);
    setError("");
  }

  async function remove(table: Table) {
    setBusy(true); setNotice(""); setError("");
    try {
      await adminApi(`/api/admin/tables/${table.id}`, { method: "DELETE" });
      if (preview?.id === table.id) setPreview(null);
      if (editing === table.id) setEditing(null);
      setNotice({ text: "Meja dihapus. Riwayat transaksi tetap tersimpan.", subject: <Text value={`Meja ${table.tableNumber}`} /> }); reload();
    } finally { setBusy(false); }
  }

  const currentPage = Math.min(page, Math.max(1, Math.ceil(tables.length / pageSize)));
  const qrUrl = preview ? new URL(preview.orderUrl, typeof window === "undefined" ? "http://localhost" : window.location.origin).href : "";
  const downloadHref = qrSvg ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(qrSvg)}` : "";
  return <div className="admin-stack">
    {error && <Alert className="inline-alert" role="alert">{t(error)}</Alert>}

    {editing && (
      <dialog
        ref={editorRef}
        className="app-dialog pos-dialog table-editor-modal"
        aria-labelledby="table-editor-title"
        onCancel={(event) => {
          event.preventDefault();
          if (!busy) setEditing(null);
        }}
      >
        <form className="admin-form" onSubmit={save}>
          <div className="admin-section-head">
            <h2 id="table-editor-title">{editing === "new" ? t("Meja baru") : t("Ubah nomor meja")}</h2>
            <Button className="icon-button modal-close-button" type="button" aria-label={t("Tutup")} title={t("Tutup")} disabled={busy} onClick={() => setEditing(null)}>
              <XIcon size={18} weight="bold" aria-hidden="true" />
            </Button>
          </div>
          <fieldset className="admin-form-grid" disabled={busy} aria-label={t("Detail meja")}>
            <label className="admin-form-wide">
              {t("Nomor meja *")}
              <Input className="text-field" required maxLength={30} value={number} onChange={(event) => setNumber(event.target.value)} />
              {fields.tableNumber && <small className="field-error">{fields.tableNumber.join(", ")}</small>}
            </label>
          </fieldset>
          <div className="admin-actions">
            <Button className="primary-button" disabled={busy}>{busy ? t("Menyimpan…") : t("Simpan Meja")}</Button>
            <Button className="secondary-button" type="button" disabled={busy} onClick={() => setEditing(null)}>{t("Batal")}</Button>
          </div>
        </form>
      </dialog>
    )}

    <Section
      id="admin-tables"
      title={t("Daftar meja")}
      description={t("Atur nomor meja dan unduh kode QR unik untuk meja yang aktif.")}
      actions={<Button className="primary-button" disabled={busy} onClick={() => begin()}>{t("Tambah Meja")}</Button>}
    >
      <section className="admin-table-list">
        {loading ? (
          <LoadingState variant="cards">{t("Memuat meja…")}</LoadingState>
        ) : !tables.length ? (
          <EmptyState className="empty-state">
            <h2>{t("Belum ada meja")}</h2>
            <p>{t("Tambahkan meja untuk membuat kode QR.")}</p>
          </EmptyState>
        ) : (
          <div className="admin-table-grid">
            {tables.slice((currentPage - 1) * pageSize, currentPage * pageSize).map((table) => (
              <TableCard
                revision={JSON.stringify(table)}
                className="admin-table-card"
                titleId={`admin-table-${table.id}`}
                title={t("Meja {0}", { "0": table.tableNumber })}
                status={table.status}
                selected={preview?.id === table.id}
                key={table.id}
                metadata={{
                  label: t("Pemesanan QR"),
                  value: (
                    <Switch
                      label={t("Pemesanan QR Meja {0}", { "0": table.tableNumber })}
                      checked={table.isActive}
                      disabled={busy || table.status !== "AVAILABLE"}
                      showStateLabel={true}
                      onChange={() => void toggle(table)}
                    />
                  ),
                }}
                primaryAction={
                  <Button
                    disabled={busy || !table.isActive}
                    aria-pressed={preview?.id === table.id}
                    aria-label={t("Lihat QR")}
                    onClick={() => openQr(table)}
                  >
                    <span>{t("View")}</span>
                    <QrCodeIcon size={16} weight="fill" aria-hidden="true" />
                  </Button>
                }
                actions={
                  <>
                    <TableAction action="renumber" disabled={busy || table.status !== "AVAILABLE"} onClick={() => begin(table)} />
                    <TableAction action="delete" disabled={busy || table.status !== "AVAILABLE"} onClick={() => setDeleting(table)} />
                  </>
                }
              />
            ))}
          </div>
        )}
      </section>
      <Pagination pageSize={pageSize} onPageSizeChange={setPageSize} page={currentPage} hasNext={currentPage * pageSize < tables.length} total={tables.length} onChange={setPage} disabled={busy || loading} />
    </Section>

    {deleting && <ConfirmDelete name={t("Meja {0}", { "0": deleting.tableNumber })} description={t("Meja ini dihapus dari daftar. Kode QR lama berhenti menerima pesanan; riwayat transaksi tetap tersimpan.")} onClose={() => setDeleting(null)} onConfirm={() => remove(deleting)} />}
    {preview && (
      <dialog
        ref={qrRef}
        className="app-dialog pos-dialog table-qr-modal"
        aria-labelledby="qr-title"
        onCancel={(event) => {
          event.preventDefault();
          setPreview(null);
        }}
      >
        <section className="table-card-qr-section" aria-labelledby="qr-title">
          <div className="table-card-qr-heading">
            <h2 id="qr-title">{t("Meja")}{" "}{preview.tableNumber}</h2>
            <Button type="button" className="icon-button modal-close-button" aria-label={t("Tutup")} title={t("Tutup")} onClick={() => setPreview(null)}>
              <XIcon size={18} weight="bold" aria-hidden="true" />
            </Button>
          </div>
          <div className="table-card-qr-identity"><Brand /><StatusBadge status={preview.isActive ? "ACTIVE" : "INACTIVE"} /></div>
          <div className="table-card-qr-code">
            {qrSvg ? <Image unoptimized src={downloadHref} alt={t("Kode QR untuk pemesanan Meja {0}", { "0": preview.tableNumber })} width={280} height={280} /> : <p role="status">{t("Membuat QR…")}</p>}
          </div>
          <p className="table-card-qr-hint">{t("Scan untuk memesan")}</p>
          <label className="table-card-qr-link-label">{t("Tautan tujuan")}<Input className="text-field" readOnly value={qrUrl} onFocus={(event) => event.target.select()} /></label>
          {qrSvg && <a className="primary-button table-card-qr-download" download={`meja-${preview.tableNumber.replace(/[^A-Za-z0-9_-]/g, "-")}-qr.svg`} href={downloadHref}><DownloadSimpleIcon size={17} weight="fill" aria-hidden="true" />{t("Unduh QR (SVG)")}</a>}
        </section>
      </dialog>
    )}
  </div>;
}
