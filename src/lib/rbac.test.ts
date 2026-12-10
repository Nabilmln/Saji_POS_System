import { expect, it } from "vitest";
import { isMenuEnabled, MENU_DEFINITIONS, workspaceHome } from "./rbac";

it("uses role defaults for Staff while allowing explicit menu overrides", () => {
  const defaultMenus = MENU_DEFINITIONS.filter((menu) => isMenuEnabled(menu, "STAFF"));
  expect(defaultMenus.map((menu) => menu.key)).toEqual(["/pos/serving", "/pos/attendance"]);
  expect(workspaceHome("STAFF", defaultMenus.map((menu) => menu.key))).toBe("/pos/serving");
  expect(workspaceHome("ADMIN")).toBe("/admin/reports");
  const pos = MENU_DEFINITIONS.find((menu) => menu.key === "/pos")!;
  expect(isMenuEnabled(pos, "STAFF", true)).toBe(true);
});

it("applies role and menu switches flexibly across all menus", () => {
  const pos = MENU_DEFINITIONS.find((menu) => menu.key === "/pos")!;
  const transactions = MENU_DEFINITIONS.find((menu) => menu.key === "/pos/transactions")!;
  const reports = MENU_DEFINITIONS.find((menu) => menu.key === "/admin/reports")!;
  expect(isMenuEnabled(pos, "CASHIER")).toBe(true);
  expect(isMenuEnabled(pos, "CASHIER", false)).toBe(false);
  expect(isMenuEnabled(transactions, "CASHIER", false)).toBe(false);
  expect(isMenuEnabled(reports, "CASHIER", true)).toBe(true);
  expect(isMenuEnabled(reports, "MANAGER")).toBe(true);
});

it("prefers individual user overrides over role defaults and role overrides", () => {
  const pos = MENU_DEFINITIONS.find((menu) => menu.key === "/pos")!;
  const transactions = MENU_DEFINITIONS.find((menu) => menu.key === "/pos/transactions")!;
  expect(isMenuEnabled(transactions, "CASHIER", false, true)).toBe(true);
  expect(isMenuEnabled(transactions, "CASHIER", true, false)).toBe(false);
  expect(isMenuEnabled(transactions, "CASHIER", true)).toBe(true);
  expect(isMenuEnabled(transactions, "STAFF", false, true)).toBe(true);
  expect(isMenuEnabled(pos, "CASHIER", true, false)).toBe(false);
});
