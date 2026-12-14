import { ATTENDANCE_STATUS_LABELS } from "./attendance";
import { MENU_DEFINITIONS, ROLE_LABELS, type StaffRole } from "../rbac";

export type ActivityLogItem = {
  id: string;
  actorType: string;
  actorName: string | null;
  actorEmail: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  tableNumber: string | null;
  targetName: string | null;
  reason: string | null;
  details: Record<string, unknown> | null;
  createdAt: string;
};

type Translate = (text: string, values?: Record<string, string | number>) => string;

const ACTION_LABELS: Record<string, string> = {
  STAFF_CREATED: "Menambah pengguna baru",
  STAFF_UPDATED: "Mengubah data pengguna",
  STAFF_DELETED: "Menghapus pengguna",
  STAFF_PASSWORD_RESET: "Mengatur ulang kata sandi",
  USER_MENU_ACCESS_UPDATED: "Mengubah akses menu pengguna",
  MENU_ACCESS_UPDATED: "Mengubah akses menu peran",
  ATTENDANCE_RECORDED: "Mencatat absensi karyawan",
  STAFF_CLOCK_IN: "Absen masuk shift",
  STAFF_CLOCK_OUT: "Absen keluar shift",
  CATEGORY_DELETED: "Menghapus kategori menu",
  TABLE_DELETED: "Menghapus meja",
  ORDER_ITEM_VOIDED: "Membatalkan item pesanan",
  RESERVATION_CREATED: "Membuat reservasi meja",
  RESERVATION_CHECKED_IN: "Check-in reservasi",
  RESERVATION_CANCELLED: "Membatalkan reservasi",
  SESSION_PAID: "Menyelesaikan pembayaran",
  SESSION_CLOSED_EMPTY: "Menutup sesi meja kosong",
  SESSION_CLOSED_ALL_VOID: "Menutup sesi (semua item dibatalkan)",
};

const ENTITY_LABELS: Record<string, string> = {
  STAFF_PROFILE: "Pengguna",
  USER_MENU_ACCESS: "Akses Menu",
  ROLE_MENU_ACCESS: "Akses Menu",
  STAFF_ATTENDANCE: "Absensi",
  CATEGORY: "Kategori",
  MENU_ITEM: "Menu",
  TABLE: "Meja",
  TABLE_SESSION: "Sesi Meja",
  ORDER: "Pesanan",
  ORDER_ITEM: "Pesanan",
  PAYMENT: "Pembayaran",
  RESERVATION: "Reservasi",
  STORE_SETTINGS: "Pengaturan",
};

const MENU_LABEL_BY_KEY = new Map(MENU_DEFINITIONS.map((menu) => [menu.key, menu.label]));

function formatIdr(raw: unknown, locale: "id" | "en"): string | null {
  const num = typeof raw === "number" ? raw : typeof raw === "string" && /^\d+$/.test(raw) ? Number(raw) : NaN;
  if (!Number.isFinite(num)) return null;
  return `Rp ${new Intl.NumberFormat(locale === "id" ? "id-ID" : "en-US").format(num)}`;
}

function roleLabel(role: unknown, t: Translate): string {
  if (typeof role === "string" && role in ROLE_LABELS) {
    return t(ROLE_LABELS[role as StaffRole]);
  }
  return String(role ?? "");
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

export function formatActionLabel(action: string, t: Translate): string {
  const mapped = ACTION_LABELS[action];
  if (mapped) return t(mapped);
  return action
    .toLowerCase()
    .split("_")
    .map((word) => (word ? word[0].toUpperCase() + word.slice(1) : ""))
    .join(" ");
}

export function formatEntityLabel(entityType: string, t: Translate): string {
  const mapped = ENTITY_LABELS[entityType];
  if (mapped) return t(mapped);
  return entityType
    .toLowerCase()
    .split("_")
    .map((word) => (word ? word[0].toUpperCase() + word.slice(1) : ""))
    .join(" ");
}

export function formatActorDisplay(row: Pick<ActivityLogItem, "actorName" | "actorEmail" | "actorType">, t: Translate): {
  primary: string;
  secondary: string | null;
} {
  if (row.actorName) {
    return { primary: row.actorName, secondary: row.actorEmail };
  }
  if (row.actorEmail) {
    return { primary: row.actorEmail, secondary: null };
  }
  if (row.actorType === "CUSTOMER") return { primary: t("Pelanggan"), secondary: null };
  if (row.actorType === "SYSTEM") return { primary: t("Sistem"), secondary: null };
  return { primary: t("Staf"), secondary: null };
}

export function formatActivitySummary(row: ActivityLogItem, t: Translate, locale: "id" | "en"): string {
  const details = row.details ?? {};
  const parts: string[] = [];

  if (row.tableNumber) {
    parts.push(`${t("Meja")} ${row.tableNumber}`);
  }

  switch (row.action) {
    case "STAFF_CREATED": {
      if (row.targetName) parts.push(row.targetName);
      if (details.role) parts.push(`${t("Peran")}: ${roleLabel(details.role, t)}`);
      break;
    }
    case "STAFF_UPDATED": {
      const before = asRecord(details.before);
      const after = asRecord(details.after);
      const target = row.targetName ?? (typeof after?.displayName === "string" ? after.displayName : null);
      if (target) parts.push(target);
      if (before && after) {
        if (before.displayName !== after.displayName && typeof before.displayName === "string" && typeof after.displayName === "string") {
          parts.push(`${t("Nama")}: ${before.displayName} → ${after.displayName}`);
        }
        if (before.role !== after.role) {
          parts.push(`${t("Peran")}: ${roleLabel(before.role, t)} → ${roleLabel(after.role, t)}`);
        }
        if (before.isActive !== after.isActive) {
          parts.push(`${t("Akses Sistem")}: ${t(before.isActive ? "Aktif" : "Dicabut")} → ${t(after.isActive ? "Aktif" : "Dicabut")}`);
        }
      }
      break;
    }
    case "STAFF_DELETED": {
      const deletedName = typeof details.displayName === "string" ? details.displayName : row.targetName;
      if (deletedName) parts.push(deletedName);
      break;
    }
    case "STAFF_PASSWORD_RESET": {
      if (row.targetName) parts.push(row.targetName);
      break;
    }
    case "USER_MENU_ACCESS_UPDATED":
    case "MENU_ACCESS_UPDATED": {
      if (row.targetName) parts.push(row.targetName);
      else if (details.role) parts.push(`${t("Peran")}: ${roleLabel(details.role, t)}`);
      const menuKey = typeof details.menuKey === "string" ? details.menuKey : "";
      const menuName = MENU_LABEL_BY_KEY.get(menuKey);
      const statusText =
        details.enabled === true
          ? t("Diaktifkan")
          : details.enabled === false
            ? t("Dinonaktifkan")
            : t("Mengikuti peran");
      if (menuName) parts.push(`${t(menuName)}: ${statusText}`);
      else parts.push(statusText);
      break;
    }
    case "SESSION_PAID": {
      const total = formatIdr(details.grandTotalIdr, locale);
      const cash = formatIdr(details.cashReceivedIdr, locale);
      if (total) parts.push(`${t("Total")}: ${total}`);
      if (cash) parts.push(`${t("Tunai")}: ${cash}`);
      break;
    }
    case "CATEGORY_DELETED": {
      if (typeof details.name === "string") parts.push(details.name);
      break;
    }
    case "TABLE_DELETED": {
      if (!row.tableNumber && typeof details.tableNumber === "string") {
        parts.push(`${t("Meja")} ${details.tableNumber}`);
      }
      break;
    }
    case "ATTENDANCE_RECORDED": {
      if (typeof details.shiftDate === "string") parts.push(details.shiftDate);
      if (typeof details.status === "string" && details.status in ATTENDANCE_STATUS_LABELS) {
        parts.push(t(ATTENDANCE_STATUS_LABELS[details.status as keyof typeof ATTENDANCE_STATUS_LABELS]));
      }
      break;
    }
    case "SESSION_CLOSED_ALL_VOID": {
      if (typeof details.itemCount === "number") {
        parts.push(`${details.itemCount} ${t("item dibatalkan")}`);
      }
      break;
    }
    default:
      break;
  }

  if (row.reason) {
    parts.push(row.reason);
  }

  return parts.length ? parts.join(" · ") : "—";
}
