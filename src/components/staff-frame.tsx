"use client";

import { useLocale } from "@/components/locale-provider";
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ChartLineUpIcon,
  ForkKnifeIcon,
  TagIcon,
  QrCodeIcon,
  UsersIcon,
  SquaresFourIcon,
  CalendarBlankIcon,
  ReceiptIcon,
  SignOutIcon,
  ShieldCheckIcon,
  ClockCounterClockwiseIcon,
  ClockIcon,
} from "@phosphor-icons/react";
import { StaffShell } from "@/components/app-shells";
import { EntryHeader } from "@/components/ui/entry-header";
import { Button, LoadingState } from "@/components/ui/controls";
import { adminApi, AdminApiError } from "@/lib/admin/client";
import { authClient } from "@/lib/auth/client";
import type { StaffRole } from "@/lib/auth/access";

type NavLink = { href: string; label: string; icon: ReactNode };
type NavGroup = { label: string; links: NavLink[] };

const ADMIN_GROUPS: NavGroup[] = [
  {
    label: "Penjualan",
    links: [
      { href: "/admin/reports", label: "Dashboard", icon: <ChartLineUpIcon size={19} weight="fill" /> },
      { href: "/admin/settings", label: "Diskon & Pajak", icon: <TagIcon size={19} weight="fill" /> },
    ],
  },
  {
    label: "Restoran",
    links: [
      { href: "/admin/menus", label: "Menu & Kategori", icon: <ForkKnifeIcon size={19} weight="fill" /> },
      { href: "/admin/tables", label: "Meja & QR", icon: <QrCodeIcon size={19} weight="fill" /> },
    ],
  },
  {
    label: "Tim & Sistem",
    links: [
      { href: "/admin/staff", label: "Manajemen Pengguna", icon: <UsersIcon size={19} weight="fill" /> },
      { href: "/admin/attendance", label: "Absensi Karyawan", icon: <ClockIcon size={19} weight="fill" /> },
      { href: "/admin/access", label: "Akses Menu", icon: <ShieldCheckIcon size={19} weight="fill" /> },
      { href: "/admin/logs", label: "Log Aktivitas", icon: <ClockCounterClockwiseIcon size={19} weight="fill" /> },
    ],
  },
];

const STAFF_BASE_GROUPS: NavGroup[] = [
  {
    label: "Pelayanan",
    links: [
      { href: "/pos", label: "Meja & Pesanan", icon: <SquaresFourIcon size={19} weight="fill" /> },
      { href: "/pos/reservations", label: "Reservasi", icon: <CalendarBlankIcon size={19} weight="fill" /> },
    ],
  },
  {
    label: "Riwayat & Absensi",
    links: [
      { href: "/pos/transactions", label: "Riwayat Transaksi", icon: <ReceiptIcon size={19} weight="fill" /> },
      { href: "/pos/attendance", label: "Absensi", icon: <ClockIcon size={19} weight="fill" /> },
    ],
  },
];

const STAFF_MANAGEMENT_LINKS: NavLink[] = [
  { href: "/admin/reports", label: "Dashboard", icon: <ChartLineUpIcon size={19} weight="fill" /> },
  { href: "/admin/menus", label: "Menu & Kategori", icon: <ForkKnifeIcon size={19} weight="fill" /> },
  { href: "/admin/tables", label: "Meja & QR", icon: <QrCodeIcon size={19} weight="fill" /> },
  { href: "/admin/settings", label: "Diskon & Pajak", icon: <TagIcon size={19} weight="fill" /> },
  { href: "/admin/attendance", label: "Absensi Karyawan", icon: <ClockIcon size={19} weight="fill" /> },
  { href: "/admin/staff", label: "Manajemen Pengguna", icon: <UsersIcon size={19} weight="fill" /> },
];

function resolveMenuKey(pathname: string): string {
  if (pathname === "/pos" || pathname.startsWith("/pos/tables") || pathname.startsWith("/pos/payments")) return "/pos";
  if (pathname.startsWith("/pos/reservations")) return "/pos/reservations";
  if (pathname.startsWith("/pos/transactions")) return "/pos/transactions";
  if (pathname.startsWith("/pos/attendance")) return "/pos/attendance";
  return pathname;
}

export function StaffFrame({
  role: expectedRole,
  panel,
  children,
}: {
  role?: "ADMIN" | "CASHIER";
  panel?: "ADMIN" | "STAFF";
  children: ReactNode;
}) {
  const { t } = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const loginPath = "/login";
  const targetPanel = panel ?? (expectedRole === "ADMIN" ? "ADMIN" : "STAFF");

  const [name, setName] = useState("");
  const [actualRole, setActualRole] = useState<StaffRole | null>(null);
  const [enabledMenus, setEnabledMenus] = useState<string[] | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "login" | "forbidden" | "error">("loading");
  const [logoutError, setLogoutError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([
      adminApi<{ displayName: string; role: StaffRole }>("/api/me"),
      adminApi<{ enabledMenus: string[] }>("/api/staff/menu-access"),
    ])
      .then(([user, access]) => {
        if (!active) return;
        setName(user.displayName);
        setActualRole(user.role);
        setEnabledMenus(access.enabledMenus);

        if (user.role === "ADMIN") {
          setState(pathname.startsWith("/pos") ? "forbidden" : "ready");
          return;
        }

        if (pathname.startsWith("/admin/access") || pathname.startsWith("/admin/logs")) {
          setState("forbidden");
          return;
        }

        const key = resolveMenuKey(pathname);
        if (!access.enabledMenus.includes(key)) {
          setState("forbidden");
          return;
        }

        setState("ready");
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setState(
          cause instanceof AdminApiError && cause.status === 401
            ? "login"
            : cause instanceof AdminApiError && cause.status === 403
              ? "forbidden"
              : "error",
        );
      });
    return () => {
      active = false;
    };
  }, [pathname]);

  const shellRole = actualRole === "ADMIN" ? "Admin" : targetPanel === "ADMIN" && !actualRole ? "Admin" : "Kasir";

  if (state === "loading") {
    return (
      <StaffShell role={shellRole} title={t("Memeriksa akses…")} navigation={null}>
        <LoadingState variant="page">{t("Memeriksa akses…")}</LoadingState>
      </StaffShell>
    );
  }

  if (state !== "ready" || !actualRole) {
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
          <Link className="primary-button" href={state === "forbidden" && actualRole ? (actualRole === "ADMIN" ? "/admin/reports" : "/pos") : loginPath}>
            {t(state === "forbidden" && actualRole ? "Kembali ke Beranda" : "Masuk")}
          </Link>
        )}
      </main>
    );
  }

  const allowedSet = new Set(enabledMenus ?? []);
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

  const links = groups.flatMap((group) => group.links);
  const activeKey = resolveMenuKey(pathname);
  const current = links.find((link) => link.href === activeKey);
  const roleCaption = actualRole === "ADMIN" ? "Pemilik eksklusif" : actualRole === "MANAGER" ? "Manajer" : "Kasir";

  const navigation = (
    <>
      {groups.map((group, index) => (
        <div className="staff-nav-group" role="group" aria-labelledby={`navigation-${actualRole}-${index}`} key={group.label}>
          <p className="staff-nav-label" id={`navigation-${actualRole}-${index}`}>{t(group.label)}</p>
          {group.links.map((link) => (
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
          ))}
        </div>
      ))}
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
    </>
  );

  return (
    <StaffShell
      role={actualRole === "ADMIN" ? "Admin" : "Kasir"}
      title={pathname.startsWith("/pos/payments") ? t("Pembayaran Tunai") : current?.label ?? "Saji"}
      navigation={navigation}
    >
      {children}
    </StaffShell>
  );
}
