import type { ToggleableRole } from "@/lib/rbac";

export type MenuAccessPerson = {
  userId: string;
  displayName: string;
  email: string | null;
  role: ToggleableRole;
};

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
