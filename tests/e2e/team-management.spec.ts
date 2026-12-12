import { randomUUID } from "node:crypto";
import { test, expect, signIn, call } from "./fixtures";

test("the owner uses one full-width workspace for users and menu access", async ({ page }) => {
  await signIn(page, "admin");
  await page.goto("/admin/staff");
  await expect(page.getByRole("tablist")).toHaveCount(0);
  await expect(page.getByRole("table", { name: "Daftar pengguna" })).toBeVisible();
  await expect(page.locator(".workspace-detail")).toHaveCount(0);
  await expect(page.locator(".staff-sidebar a[href='/admin/access']")).toHaveCount(0);

  await page.getByRole("button", { name: "Akses Peran", exact: true }).click();
  const roleDialog = page.getByRole("dialog", { name: "Akses Bawaan Peran" });
  await expect(roleDialog).toBeVisible();
  await expect(roleDialog.getByRole("switch", { name: "Penyajian (Kasir)", exact: true })).toBeVisible();
  await roleDialog.getByRole("button", { name: "Tutup", exact: true }).click();
  await expect(roleDialog).toHaveCount(0);

  await page.getByRole("button", { name: "Data Absensi", exact: true }).click();
  const attendanceDialog = page.getByRole("dialog", { name: "Ringkasan absensi bulanan" });
  await expect(attendanceDialog).toBeVisible();
  await attendanceDialog.getByRole("button", { name: "Tutup", exact: true }).click();
  await expect(attendanceDialog).toHaveCount(0);

  await page.getByRole("button", { name: "Tambah Pengguna" }).click();
  const editor = page.getByRole("dialog", { name: "Pengguna baru" });
  await expect(editor).toBeVisible();
  await expect(editor.getByRole("combobox", { name: "Peran" })).toBeVisible();
  await editor.getByRole("button", { name: "Batal", exact: true }).click();
  await expect(editor).toHaveCount(0);

  await page.goto("/admin/access");
  await expect(page).toHaveURL(/\/admin\/staff$/);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("individual menu access changes the menu and API for only the selected account", async ({ page, browser, data }, testInfo) => {
  await signIn(page, "admin");
  const suffix = randomUUID().slice(0, 8);
  const displayName = `Menu Cashier ${suffix}`;
  const email = `menu-${suffix}@example.test`;
  const password = "individual-menu-test-password";
  const phone = "081234567891";
  const created = await call(page.request, "/admin/staff", "POST", { displayName, email, phone, password, role: "CASHIER" });
  await expect(created).toBeOK();
  const { userId } = (await created.json()).data;
  data.staffIds.push(userId);
  const settingsPath = `/admin/menu-access/people/${userId}`;

  const context = await browser.newContext();
  try {
    const cashier = await context.newPage();
    await cashier.goto("/login");
    await cashier.getByLabel("Email", { exact: true }).fill(email);
    await cashier.getByLabel("Kata sandi", { exact: true }).fill(password);
    await cashier.getByRole("button", { name: "Masuk", exact: true }).click();
    await expect(cashier).toHaveURL(/\/pos$/);
    expect((await call(cashier.request, "/staff/serving")).status()).toBe(403);
    expect((await call(cashier.request, settingsPath)).status()).toBe(403);
    expect((await call(cashier.request, "/admin/menu-access/people")).status()).toBe(403);

    await page.goto("/admin/staff");
    const table = page.getByRole("table", { name: "Daftar pengguna" });
    const row = table.locator("tbody tr", { hasText: email });
    await expect(row).toBeVisible();
    await row.getByRole("button", { name: "Akses", exact: true }).click();
    const accessModal = page.getByRole("dialog", { name: `Akses menu untuk ${displayName}` });
    await expect(accessModal).toBeVisible();

    const serving = accessModal.getByRole("combobox", { name: `Akses Penyajian untuk ${displayName}` });
    await serving.selectOption("allow");
    await expect(serving).toHaveValue("allow");
    expect((await call(cashier.request, "/staff/serving")).status()).toBe(200);
    await cashier.reload();
    await expect(cashier.getByRole("link", { name: "Penyajian", exact: true })).toBeVisible();
    expect((await call(page.request, settingsPath, "PATCH", { role: "CASHIER", menuKey: "/pos", enabled: false })).status()).toBe(409);

    const transactions = accessModal.getByRole("combobox", { name: `Akses Riwayat Transaksi untuk ${displayName}` });
    await transactions.selectOption("deny");
    await expect(transactions).toHaveValue("deny");
    expect((await call(cashier.request, "/staff/payments")).status()).toBe(403);
    await transactions.selectOption("default");
    await expect(transactions).toHaveValue("default");
    expect((await call(cashier.request, "/staff/payments")).status()).toBe(200);

    const other = await browser.newPage();
    try {
      await signIn(other);
      expect((await call(other.request, "/staff/serving")).status()).toBe(403);
    } finally { await other.close(); }

    await page.screenshot({ path: testInfo.outputPath("individual-access-desktop.png"), fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "English", exact: true }).click();
    await expect(page.getByRole("dialog", { name: `Menu access for ${displayName}` })).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath("individual-access-mobile-en.png"), fullPage: true });

    await expect(await call(page.request, `/admin/staff/${userId}`, "PATCH", { role: "STAFF" })).toBeOK();
    const settings = await (await call(page.request, settingsPath)).json();
    expect(settings.data.menus.find((menu: { menuKey: string }) => menu.menuKey === "/pos/serving").override).toBeNull();
    expect((await call(page.request, settingsPath, "PATCH", { role: "STAFF", menuKey: "/pos", enabled: true })).status()).toBe(403);
  } finally { await context.close(); }
});
