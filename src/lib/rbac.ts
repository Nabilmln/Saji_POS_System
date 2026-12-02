export const TEAM_ROLES = ["STAFF", "CASHIER", "MANAGER"] as const;
export type ToggleableRole = (typeof TEAM_ROLES)[number];
export type StaffRole = "ADMIN" | ToggleableRole;

export const ROLE_LABELS: Record<StaffRole, string> = {
  ADMIN: "Pemilik",
  MANAGER: "Manajer",
  CASHIER: "Kasir",
  STAFF: "Staf",
};

export type MenuDefinition = {
  key: string;
  label: string;
  panel: "STAFF" | "ADMIN";
  defaultRoles: ToggleableRole[];
};

export const MENU_DEFINITIONS: MenuDefinition[] = [
  // Staff / POS Panel menus
  { key: "/pos", label: "Meja & Pesanan", panel: "STAFF", defaultRoles: ["CASHIER", "MANAGER"] },
  { key: "/pos/serving", label: "Penyajian", panel: "STAFF", defaultRoles: ["STAFF"] },
  { key: "/pos/reservations", label: "Reservasi", panel: "STAFF", defaultRoles: ["CASHIER", "MANAGER"] },
  { key: "/pos/transactions", label: "Riwayat Transaksi", panel: "STAFF", defaultRoles: ["CASHIER", "MANAGER"] },
  { key: "/pos/attendance", label: "Absensi Saya", panel: "STAFF", defaultRoles: ["STAFF", "CASHIER", "MANAGER"] },
  // Management menus available to managers
  { key: "/admin/reports", label: "Dashboard", panel: "ADMIN", defaultRoles: ["MANAGER"] },
  { key: "/admin/menus", label: "Menu & Kategori", panel: "ADMIN", defaultRoles: ["MANAGER"] },
  { key: "/admin/tables", label: "Meja & QR", panel: "ADMIN", defaultRoles: ["MANAGER"] },
  { key: "/admin/attendance", label: "Absensi Karyawan", panel: "ADMIN", defaultRoles: ["MANAGER"] },
];

export function isMenuLocked(menuKey: string, role: ToggleableRole): boolean {
  return (role === "CASHIER" && menuKey === "/pos") ||
    (role !== "CASHIER" && menuKey === "/pos/attendance");
}

export function canAssignMenu(menu: MenuDefinition, role: ToggleableRole): boolean {
  if (role === "STAFF") return menu.key === "/pos/serving" || menu.key === "/pos/attendance";
  return menu.panel === "STAFF" || role === "MANAGER";
}

export function isMenuEnabled(menu: MenuDefinition, role: ToggleableRole, roleOverride?: boolean, userOverride?: boolean): boolean {
  return canAssignMenu(menu, role) && (isMenuLocked(menu.key, role) ||
    (userOverride ?? roleOverride ?? menu.defaultRoles.includes(role)));
}

export function workspaceHome(role: StaffRole, enabledMenus: string[] = []): string {
  if (role === "ADMIN") return "/admin/reports";
  return enabledMenus[0] ?? "/pos/attendance";
}
