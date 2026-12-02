import { expect, it } from "vitest";
import { isMenuEnabled, MENU_DEFINITIONS, workspaceHome } from "./rbac";

it("limits Staff to serving and personal attendance even with access overrides", () => {
  const menus = MENU_DEFINITIONS.filter((menu) => isMenuEnabled(menu, "STAFF", true));
  expect(menus.map((menu) => menu.key)).toEqual(["/pos/serving", "/pos/attendance"]);
  expect(workspaceHome("STAFF", menus.map((menu) => menu.key))).toBe("/pos/serving");
  expect(workspaceHome("ADMIN")).toBe("/admin/reports");
});

it("applies menu switches within the allowed role boundaries", () => {
  const pos = MENU_DEFINITIONS.find((menu) => menu.key === "/pos")!;
  const transactions = MENU_DEFINITIONS.find((menu) => menu.key === "/pos/transactions")!;
  const reports = MENU_DEFINITIONS.find((menu) => menu.key === "/admin/reports")!;
  expect(isMenuEnabled(pos, "CASHIER", false)).toBe(true);
  expect(isMenuEnabled(transactions, "CASHIER", false)).toBe(false);
  expect(isMenuEnabled(reports, "CASHIER", true)).toBe(false);
  expect(isMenuEnabled(reports, "MANAGER")).toBe(true);
});
