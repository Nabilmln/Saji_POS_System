"use client";

import { useLocale } from "@/components/locale-provider";
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ChartLineUpIcon,
  ForkKnifeIcon,
  PercentIcon,
  QrCodeIcon,
  UsersIcon,
  SquaresFourIcon,
  CalendarBlankIcon,
  CaretDownIcon,
  ReceiptIcon,
  SignOutIcon,
  ClockCounterClockwiseIcon,
  ClockIcon,
  ShieldCheckIcon,
  TrayIcon,
} from "@phosphor-icons/react";
import { StaffShell } from "@/components/app-shells";
import { EntryHeader } from "@/components/ui/entry-header";
import { Button, LoadingState } from "@/components/ui/controls";
import { adminApi, AdminApiError } from "@/lib/admin/client";
import { authClient } from "@/lib/auth/client";
import { ROLE_LABELS, type StaffRole } from "@/lib/rbac";

type NavLink = { href: string; label: string; icon: ReactNode };
type NavGroup = { label: string; links: NavLink[] };
type WorkspaceAccess = { displayName: string; role: StaffRole; enabledMenus: string[]; home: string };

const ADMIN_DASHBOARD_LINK: NavLink = {
  href: "/admin/reports",
  label: "Dashboard",
  icon: <ChartLineUpIcon size={19} weight="fill" />,
};

const ADMIN_GROUPS: NavGroup[] = [
  {
    label: "Manajemen Toko",
    links: [
      { href: "/admin/menus", label: "Menu & Kategori", icon: <ForkKnifeIcon size={19} weight="fill" /> },
      { href: "/admin/tables", label: "Meja & QR", icon: <QrCodeIcon size={19} weight="fill" /> },
      { href: "/pos", label: "Meja & Pesanan", icon: <SquaresFourIcon size={19} weight="fill" /> },
      { href: "/pos/serving", label: "Penyajian", icon: <TrayIcon size={19} weight="fill" /> },
      { href: "/pos/reservations", label: "Reservasi", icon: <CalendarBlankIcon size={19} weight="fill" /> },
    ],
  },
  {
    label: "Manajemen Keuangan",
    links: [
      { href: "/admin/settings", label: "Diskon & Pajak", icon: <PercentIcon size={19} weight="fill" /> },
      { href: "/pos/transactions", label: "Riwayat Transaksi", icon: <ReceiptIcon size={19} weight="fill" /> },
    ],
  },
  {
    label: "Manajemen Pengguna",
    links: [
      { href: "/admin/staff", label: "Data Pengguna", icon: <UsersIcon size={19} weight="fill" /> },
      { href: "/admin/access", label: "Akses Menu", icon: <ShieldCheckIcon size={19} weight="fill" /> },
    ],
  },
  {
    label: "Manajemen Sistem",
    links: [
      { href: "/admin/logs", label: "Log Aktivitas", icon: <ClockCounterClockwiseIcon size={19} weight="fill" /> },
    ],
  },
];

const STAFF_BASE_GROUPS: NavGroup[] = [
  {
    label: "Pelayanan",
    links: [
      { href: "/pos", label: "Meja & Pesanan", icon: <SquaresFourIcon size={19} weight="fill" /> },
      { href: "/pos/serving", label: "Penyajian", icon: <ForkKnifeIcon size={19} /> },
      { href: "/pos/reservations", label: "Reservasi", icon: <CalendarBlankIcon size={19} weight="fill" /> },
    ],
  },
  {
    label: "Riwayat & Absensi",
    links: [
      { href: "/pos/transactions", label: "Riwayat Transaksi", icon: <ReceiptIcon size={19} weight="fill" /> },
      { href: "/pos/attendance", label: "Absensi Saya", icon: <ClockIcon size={19} weight="fill" /> },
    ],
  },
];

const STAFF_MANAGEMENT_LINKS: NavLink[] = [
  { href: "/admin/reports", label: "Dashboard", icon: <ChartLineUpIcon size={19} weight="fill" /> },
  { href: "/admin/menus", label: "Menu & Kategori", icon: <ForkKnifeIcon size={19} weight="fill" /> },
  { href: "/admin/tables", label: "Meja & QR", icon: <QrCodeIcon size={19} weight="fill" /> },
  { href: "/admin/attendance", label: "Absensi Karyawan", icon: <ClockIcon size={19} weight="fill" /> },
];

function resolveMenuKey(pathname: string): string {
  if (pathname === "/admin") return "/admin/reports";
  if (pathname === "/pos" || pathname.startsWith("/pos/tables") || pathname.startsWith("/pos/payments")) return "/pos";
  if (pathname.startsWith("/pos/reservations")) return "/pos/reservations";
  if (pathname.startsWith("/pos/transactions")) return "/pos/transactions";
  if (pathname.startsWith("/pos/attendance")) return "/pos/attendance";
  return pathname;
}

export function StaffFrame({
  panel,
  children,
}: {
  panel: "ADMIN" | "STAFF";
  children: ReactNode;
}) {
  const { t } = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const menuKey = resolveMenuKey(pathname);
  const showDetails = menuKey !== "/admin/staff" && menuKey !== "/admin/access" && menuKey !== "/admin/logs" && menuKey !== "/admin/tables";
  const loginPath = "/login";
  const [result, setResult] = useState<{
    pathname: string;
    account?: WorkspaceAccess;
    state: "ready" | "login" | "forbidden" | "error";
  }>();
  const [logoutError, setLogoutError] = useState("");
  const [closedGroups, setClosedGroups] = useState<string[]>([]);

  useEffect(() => {
    let active = true;
    adminApi<WorkspaceAccess>("/api/staff/menu-access")
      .then((account) => {
        if (!active) return;
        setResult({ pathname, account, state: account.enabledMenus.includes(menuKey) ? "ready" : "forbidden" });
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setResult({ pathname, state: cause instanceof AdminApiError && cause.status === 401
            ? "login"
            : cause instanceof AdminApiError && cause.status === 403
              ? "forbidden"
              : "error" });
      });
    return () => {
      active = false;
    };
  }, [menuKey, pathname]);

  const currentResult = result?.pathname === pathname ? result : undefined;
  const state = currentResult?.state ?? "loading";
  const account = currentResult?.account;
  const shellRole = account?.role ?? (panel === "ADMIN" ? "ADMIN" : "STAFF");

  if (state === "loading") {
    return (
      <StaffShell role={shellRole} title={t("Memeriksa akses…")} navigation={null} showDetails={showDetails}>
        <LoadingState variant="page">{t("Memeriksa akses…")}</LoadingState>
      </StaffShell>
    );
  }

  if (state !== "ready" || !account) {
    return (
      <main className="entry-page">
        <EntryHeader />
        <h1>{state === "login" ? t("Masuk diperlukan") : state === "forbidden" ? t("Akses ditolak") : t("Tidak dapat memuat halaman")}</h1>
        <p className="muted">
          {state === "forbidden"
            ? t("Akun ini tidak memiliki izin untuk halaman ini.")
            : state === "login"
              ? t("Masuk dengan akun staf Anda.")
              : t("Periksa koneksi lalu coba lagi.")}
        </p>
        {state === "error" ? (
          <Button onClick={() => window.location.reload()}>{t("Coba Lagi")}</Button>
        ) : (
          <Link className="primary-button" href={account?.home ?? loginPath}>
            {t(account ? "Kembali ke Beranda" : "Masuk")}
          </Link>
        )}
      </main>
    );
  }

  const { role: actualRole, displayName: name, enabledMenus } = account;
  const allowedSet = new Set(enabledMenus);
  const groups: NavGroup[] =
    actualRole === "ADMIN"
      ? ADMIN_GROUPS
      : [
          ...STAFF_BASE_GROUPS.map((group) => ({
            ...group,
            links: group.links.filter((link) => allowedSet.has(link.href)),
          })),
          {
            label: "Manajemen",
            links: STAFF_MANAGEMENT_LINKS.filter((link) => allowedSet.has(link.href)),
          },
        ].filter((group) => group.links.length > 0);

  const links = [...(actualRole === "ADMIN" ? [ADMIN_DASHBOARD_LINK] : []), ...groups.flatMap((group) => group.links)];
  const current = links.find((link) => link.href === menuKey);
  const roleCaption = actualRole === "ADMIN" ? "Pemilik eksklusif" : ROLE_LABELS[actualRole];

  const navigation = (
    <>
      {actualRole === "ADMIN" && (
        <Link
          className={`staff-nav-item ${current?.href === ADMIN_DASHBOARD_LINK.href ? "active" : ""}`}
          href={ADMIN_DASHBOARD_LINK.href}
          aria-label={t(ADMIN_DASHBOARD_LINK.label)}
          title={t(ADMIN_DASHBOARD_LINK.label)}
          aria-current={current?.href === ADMIN_DASHBOARD_LINK.href ? "page" : undefined}
        >
          {ADMIN_DASHBOARD_LINK.icon}
          <span>{t(ADMIN_DASHBOARD_LINK.label)}</span>
        </Link>
      )}
      {groups.map((group, index) => {
        const id = `navigation-${actualRole}-${index}`;
        const open = !closedGroups.includes(group.label);
        return (
          <div className="staff-nav-group" role="group" aria-labelledby={id} key={group.label}>
            <button type="button" className="staff-nav-label" id={id} aria-expanded={open} aria-controls={`${id}-links`}
              title={t(group.label)} onClick={() => setClosedGroups((previous) => open ? [...previous, group.label] : previous.filter((label) => label !== group.label))}>
              <span>{t(group.label)}</span>
              <CaretDownIcon size={14} aria-hidden="true" />
            </button>
            <div className="staff-nav-links" id={`${id}-links`} hidden={!open}>{group.links.map((link) => (
              <Link
                className={`staff-nav-item ${current?.href === link.href ? "active" : ""}`}
                href={link.href}
                key={link.href}
                aria-label={t(link.label)}
                title={t(link.label)}
                aria-current={current?.href === link.href ? "page" : undefined}
              >
                {link.icon}
                <span>{t(link.label)}</span>
              </Link>
            ))}</div>
          </div>
        );
      })}
    </>
  );

  const accountCard = (
    <footer className="staff-sidebar-footer">
      <div className="staff-account-block" title={name}>
        <span className="account-avatar" aria-hidden="true">{name.charAt(0).toUpperCase()}</span>
        <div>
          <strong>{name}</strong>
          <small>{t(roleCaption)}</small>
        </div>
        <Button
          className="icon-button"
          aria-label={t("Keluar")}
          onClick={async () => {
            try {
              const result = await authClient.signOut();
              if (result.error) throw result.error;
              router.replace(loginPath);
              router.refresh();
            } catch {
              setLogoutError("Tidak dapat keluar. Coba lagi.");
            }
          }}
        >
          <SignOutIcon size={19} weight="fill" />
        </Button>
      </div>
      {logoutError && <p className="inline-alert" role="alert">{t(logoutError)}</p>}
    </footer>
  );

  return (
    <StaffShell
      role={actualRole}
      title={pathname.startsWith("/pos/payments") ? t("Pembayaran Tunai") : current?.label ?? "Saji"}
      navigation={navigation}
      accountCard={accountCard}
      showDetails={showDetails}
    >
      {children}
    </StaffShell>
  );
}
