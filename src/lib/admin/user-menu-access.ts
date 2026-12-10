import { canAssignMenu, isMenuEnabled, isMenuLocked, MENU_DEFINITIONS, type StaffRole, type ToggleableRole } from "@/lib/rbac";

export type MenuAccessPerson = {
  userId: string;
  displayName: string;
  email: string | null;
  phone: string | null;
  role: StaffRole;
  isActive: boolean;
  menus: UserMenuSettings["menus"];
};

export function userMenuSettings(role: ToggleableRole, byRole?: Map<string, boolean>, byUser?: Map<string, boolean>): UserMenuSettings {
  return {
    role,
    menus: MENU_DEFINITIONS.filter((menu) => canAssignMenu(menu, role)).map((menu) => {
      const roleOverride = byRole?.get(menu.key);
      const override = byUser?.get(menu.key);
      return {
        menuKey: menu.key,
        label: menu.label,
        locked: isMenuLocked(menu.key, role),
        roleEnabled: isMenuEnabled(menu, role, roleOverride),
        override: override ?? null,
        enabled: isMenuEnabled(menu, role, roleOverride, override),
      };
    }),
  };
}

export type UserMenuSettings = {
  role: ToggleableRole;
  menus: {
    menuKey: string;
    label: string;
    locked: boolean;
    roleEnabled: boolean;
    override: boolean | null;
    enabled: boolean;
  }[];
};
