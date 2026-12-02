"use client";

import { useLocale } from "@/components/locale-provider";

import Link from "next/link";
import { ROLE_LABELS, type StaffRole } from "@/lib/rbac";
import { createContext, Suspense, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { QrCodeIcon, ReceiptIcon, SidebarSimpleIcon } from "@phosphor-icons/react";
import { Brand } from "@/components/ui/brand";
import { LanguageSwitch } from "@/components/ui/language-switch";
import { NoticeProvider } from "@/components/ui/notice";
import { ConfirmationProvider } from "@/components/ui/confirmation";
import { EntranceMotion } from "@/components/ui/entrance-motion";
import { Button } from "@/components/ui/controls";

const DetailTarget = createContext<HTMLElement | null>(null);
const HeaderActionTarget = createContext<HTMLElement | null>(null);

export function HeaderAction({ children }: { children: ReactNode }) {
  const target = useContext(HeaderActionTarget);
  return target ? createPortal(children, target) : null;
}

export function DetailPane({ children, footer, revision }: { children: ReactNode; footer?: ReactNode; revision?: string }) {
  const target = useContext(DetailTarget);
  const content = useRef<HTMLDivElement>(null);
  const { t } = useLocale();
  return target ? createPortal(<div ref={content} className={`detail-pane${footer ? " detail-pane-with-footer" : ""}`}>{footer ? <><div className="detail-pane-content" tabIndex={0} role="region" aria-label={t("Rincian pilihan")}>{children}</div><div className="detail-pane-footer">{footer}</div></> : children}<Suspense fallback={null}><EntranceMotion target={content} variant="content" revision={revision} /></Suspense></div>, target) : null;
}

export function CustomerShell({ tableNumber, children, footer, revision }: {
  tableNumber?: string; children: ReactNode; footer?: ReactNode; revision?: string;
}) {
  const { t } = useLocale();
  const content = useRef<HTMLElement>(null);
  return <div className="customer-page">
    <header className="customer-header">
      <Link className="brand-link" href="/" aria-label={t("Saji beranda")}><Brand /></Link>
      <div className="customer-header-actions">{tableNumber && <span className="table-badge">{t("Meja")}{" "}{tableNumber}</span>}<LanguageSwitch /></div>
    </header>
    <main ref={content} className="customer-main">{children}</main>
    <Suspense fallback={null}><EntranceMotion target={content} variant="content" revision={revision} /></Suspense>
    {footer}
  </div>;
}

export function StaffShell({ role, title, navigation, accountCard, showDetails = true, children }: {
  role: StaffRole; title: string; navigation: ReactNode; accountCard?: ReactNode; showDetails?: boolean; children: ReactNode;
}) {
  const { t } = useLocale();
  const content = useRef<HTMLElement>(null);
  const [target, setTarget] = useState<HTMLElement | null>(null);
  const [headerTarget, setHeaderTarget] = useState<HTMLElement | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [hoverNavigation, setHoverNavigation] = useState(false);
  const [sidebarHovered, setSidebarHovered] = useState(false);
  const [sidebarFocused, setSidebarFocused] = useState(false);
  const navigationCollapsed = hoverNavigation ? !sidebarHovered && !sidebarFocused : collapsed;
  const navigationId = useId();
  useEffect(() => {
    const media = window.matchMedia("(min-width: 640px) and (hover: hover) and (pointer: fine)");
    const updateMode = () => setHoverNavigation(media.matches);
    const timer = window.setTimeout(() => {
      updateMode();
      try { setCollapsed(localStorage.getItem("saji:sidebar-collapsed") === "true"); } catch { /* Navigation still works without saved preferences. */ }
    }, 0);
    media.addEventListener("change", updateMode);
    return () => { window.clearTimeout(timer); media.removeEventListener("change", updateMode); };
  }, []);
  function toggleNavigation() {
    const next = !collapsed;
    setCollapsed(next);
    try { localStorage.setItem("saji:sidebar-collapsed", String(next)); } catch { /* Keep the preference for this workspace. */ }
  }
  return <NoticeProvider><ConfirmationProvider><DetailTarget value={showDetails ? target : null}><HeaderActionTarget value={headerTarget}><div className={`staff-shell${navigationCollapsed ? " sidebar-collapsed" : ""}${hoverNavigation ? " hover-navigation" : ""}${showDetails ? "" : " workspace-wide"}`}>
    <header className="workspace-heading workspace-toolbar"><div className="workspace-title"><Button type="button" className="icon-button navigation-toggle" aria-label={t(navigationCollapsed ? "Perluas navigasi" : "Ciutkan navigasi")} title={t(navigationCollapsed ? "Perluas navigasi" : "Ciutkan navigasi")} aria-expanded={!navigationCollapsed} aria-controls={navigationId} onClick={toggleNavigation}><SidebarSimpleIcon size={20} aria-hidden="true" /></Button><h1>{t(title)}</h1></div><div className="workspace-header-actions"><div ref={setHeaderTarget} className="workspace-header-slot" /><span className="workspace-role">{t(ROLE_LABELS[role])}</span><LanguageSwitch /></div></header>
    <aside className="staff-sidebar" aria-label={t("Navigasi {0}", { "0": t(ROLE_LABELS[role]) })}
      onPointerEnter={(event) => { if (event.pointerType !== "touch") setSidebarHovered(true); }}
      onPointerLeave={() => setSidebarHovered(false)}
      onFocusCapture={(event) => setSidebarFocused(event.target.matches(":focus-visible"))}
      onBlurCapture={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setSidebarFocused(false); }}>
      <div className="workspace-brand"><Brand /></div>
      <nav id={navigationId}>{navigation}</nav>
      {accountCard}
    </aside>
    <main ref={content} className="staff-content">{children}</main>
    {showDetails && <aside ref={setTarget} className="workspace-detail" tabIndex={0} aria-label={role === "ADMIN" ? t("Detail pemilik") : t("Rincian pilihan")}><div className="detail-placeholder">{role === "ADMIN" ? <QrCodeIcon size={32} weight="light" /> : <ReceiptIcon size={32} weight="light" />}<h2>{t("Rincian pilihan")}</h2><p>{role === "CASHIER" ? t("Pilih meja atau transaksi untuk melihat pesanan, tagihan, atau struk.") : t("Pilih item di area utama untuk melihat rinciannya.")}</p></div></aside>}
    <Suspense fallback={null}><EntranceMotion target={content} /></Suspense>
  </div></HeaderActionTarget></DetailTarget></ConfirmationProvider></NoticeProvider>;
}
