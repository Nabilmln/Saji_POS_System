import { test, expect, signIn } from "./fixtures";

test("the owner uses one full-width workspace for users and menu access", async ({ page }) => {
  await signIn(page, "admin");
  await page.goto("/admin/staff");
  const tabs = page.getByRole("tablist", { name: "Manajemen Pengguna" });
  const users = tabs.getByRole("tab", { name: "Pengguna", exact: true });
  const access = tabs.getByRole("tab", { name: "Akses Menu", exact: true });
  await expect(users).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("table", { name: "Daftar pengguna" })).toBeVisible();
  await expect(page.locator(".workspace-detail")).toHaveCount(0);
  await expect(page.locator(".staff-sidebar a[href='/admin/access']")).toHaveCount(0);

  await users.press("ArrowRight");
  await expect(access).toBeFocused();
  await expect(page).toHaveURL(/\/admin\/staff\?tab=access$/);
  const matrix = page.getByRole("table", { name: "Matriks akses menu" });
  await expect(matrix).toContainText("Meja & Pesanan");
  await expect(matrix).not.toContainText("/pos");
  await page.goBack();
  await expect(users).toHaveAttribute("aria-selected", "true");

  await page.getByRole("button", { name: "Tambah Pengguna" }).click();
  const editor = page.getByRole("region", { name: "Pengguna baru" });
  await expect(editor).toBeFocused();
  await expect(editor.getByRole("combobox", { name: "Peran" })).toBeVisible();
  await editor.getByRole("button", { name: "Batal", exact: true }).click();
  await expect(editor).toHaveCount(0);

  await page.goto("/admin/access");
  await expect(page).toHaveURL(/\/admin\/staff\?tab=access$/);
  await expect(matrix).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
