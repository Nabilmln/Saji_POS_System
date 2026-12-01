export type ToggleableRole = "CASHIER" | "MANAGER";

export type MenuDefinition = {
  key: string;
  label: string;
  panel: "STAFF" | "ADMIN";
  defaultRoles: ToggleableRole[];
  lockedForCashier?: boolean;
};

export const MENU_DEFINITIONS: MenuDefinition[] = [
  // Staff / POS Panel menus
  { key: "/pos", label: "Meja & Pesanan", panel: "STAFF", defaultRoles: ["CASHIER", "MANAGER"], lockedForCashier: true },
  { key: "/pos/reservations", label: "Reservasi", panel: "STAFF", defaultRoles: ["CASHIER", "MANAGER"] },
  { key: "/pos/transactions", label: "Riwayat Transaksi", panel: "STAFF", defaultRoles: ["CASHIER", "MANAGER"] },
  { key: "/pos/attendance", label: "Absensi Saya", panel: "STAFF", defaultRoles: ["CASHIER", "MANAGER"] },
  // Management / Admin feature menus (toggleable for Manager / Cashier)
  { key: "/admin/reports", label: "Dashboard", panel: "ADMIN", defaultRoles: ["MANAGER"] },
  { key: "/admin/menus", label: "Menu & Kategori", panel: "ADMIN", defaultRoles: ["MANAGER"] },
  { key: "/admin/tables", label: "Meja & QR", panel: "ADMIN", defaultRoles: ["MANAGER"] },
  { key: "/admin/settings", label: "Diskon & Pajak", panel: "ADMIN", defaultRoles: [] },
  { key: "/admin/attendance", label: "Absensi Karyawan", panel: "ADMIN", defaultRoles: ["MANAGER"] },
  { key: "/admin/staff", label: "Manajemen Pengguna", panel: "ADMIN", defaultRoles: [] },
];

export function getDefaultMenuEnabled(menuKey: string, role: ToggleableRole): boolean {
  const def = MENU_DEFINITIONS.find((item) => item.key === menuKey);
  if (!def) return false;
  if (def.lockedForCashier && role === "CASHIER") return true;
  return def.defaultRoles.includes(role);
}
