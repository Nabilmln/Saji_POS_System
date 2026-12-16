import { randomUUID } from "node:crypto";
import { test, expect, signIn, call } from "./fixtures";

test("the owner uses one full-width workspace for users and menu access", async ({ page }) => {
  await signIn(page, "admin");
  await page.goto("/admin/staff");
  await expect(page.getByRole("tablist")).toHaveCount(0);
  const table = page.getByRole("table", { name: "Daftar pengguna" });
  await expect(table).toBeVisible();
  await expect(table.getByRole("columnheader", { name: "Akses", exact: true })).toHaveCount(0);
  await expect(table.getByRole("columnheader", { name: "Absensi", exact: true })).toBeVisible();
  await expect(table.getByRole("columnheader", { name: "Dibuat", exact: true })).toHaveCount(0);
  await expect(page.getByRole("searchbox", { name: "Cari pengguna" })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Filter peran" })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Status akses" })).toBeVisible();
  await expect(page.getByLabel("Ringkasan pengguna")).toBeVisible();
  await expect(page.locator(".workspace-detail")).toHaveCount(0);
  await expect(page.locator(".staff-sidebar a[href='/admin/access']")).toHaveCount(1);

  await page.getByRole("button", { name: "Tambah Pengguna" }).click();
  const editor = page.getByRole("dialog", { name: "Pengguna baru" });
  await expect(editor).toBeVisible();
  await expect(editor.getByRole("group", { name: "Peran" })).toBeVisible();
  await expect(editor.getByRole("group", { name: "Status Karyawan" })).toHaveCount(0);
  await editor.getByRole("button", { name: "Batal", exact: true }).click();
  await expect(editor).toHaveCount(0);

  await page.goto("/admin/access");
  await expect(page).toHaveURL(/\/admin\/access$/);
  await expect(page.getByRole("table", { name: "Matriks akses menu" })).toBeVisible();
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
    expect((await call(cashier.request, "/admin/reports/revenue")).status()).toBe(403);
    expect((await call(cashier.request, settingsPath)).status()).toBe(403);
    expect((await call(cashier.request, "/admin/menu-access/people")).status()).toBe(403);

    await page.goto("/admin/staff");
    const table = page.getByRole("table", { name: "Daftar pengguna" });
    const row = table.locator("tbody tr", { hasText: email });
    await expect(row).toBeVisible();
    await row.getByRole("button", { name: "Edit", exact: true }).click();
    const editModal = page.getByRole("dialog", { name: "Ubah profil pengguna" });
    await expect(editModal).toBeVisible();
    await expect(editModal.getByLabel("Nama lengkap", { exact: true })).toHaveValue(displayName);
    await expect(editModal.getByLabel("Nama lengkap", { exact: true })).toHaveAttribute("placeholder", displayName);
    await editModal.getByRole("button", { name: "Batal", exact: true }).click();
    await expect(editModal).toHaveCount(0);

    await page.goto("/admin/access");
    const accessTable = page.getByRole("table", { name: "Matriks akses menu" });
    const accessRow = accessTable.locator("tbody tr", { hasText: displayName });
    await expect(accessRow).toBeVisible();

    const dashboard = accessRow.getByRole("switch", { name: `Akses Dashboard untuk ${displayName}` });
    await dashboard.click();
    await expect(dashboard).toBeChecked();
    expect((await call(cashier.request, "/admin/reports/revenue?from=2026-01-01&to=2026-01-07")).status()).toBe(200);
    await cashier.reload();
    await expect(cashier.getByRole("link", { name: "Dashboard", exact: true })).toBeVisible();
    expect((await call(page.request, settingsPath, "PATCH", { role: "CASHIER", menuKey: "/pos", enabled: false })).status()).toBe(200);
    expect((await call(page.request, settingsPath, "PATCH", { role: "CASHIER", menuKey: "/pos", enabled: null })).status()).toBe(200);

    const transactions = accessRow.getByRole("switch", { name: `Akses Riwayat Transaksi untuk ${displayName}` });
    await transactions.click();
    await expect(transactions).not.toBeChecked();
    expect((await call(cashier.request, "/staff/payments")).status()).toBe(403);
    await transactions.click();
    await expect(transactions).toBeChecked();
    expect((await call(cashier.request, "/staff/payments")).status()).toBe(200);

    const other = await browser.newPage();
    try {
      await signIn(other);
      expect((await call(other.request, "/admin/reports/revenue")).status()).toBe(403);
    } finally { await other.close(); }

    await page.screenshot({ path: testInfo.outputPath("individual-access-desktop.png"), fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "English", exact: true }).click();
    await expect(page.getByRole("table", { name: "Menu access matrix" })).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath("individual-access-mobile-en.png"), fullPage: true });

    await expect(await call(page.request, `/admin/staff/${userId}`, "PATCH", { role: "STAFF" })).toBeOK();
    const settings = await (await call(page.request, settingsPath)).json();
    expect(settings.data.menus.find((menu: { menuKey: string }) => menu.menuKey === "/pos/attendance").override).toBeNull();
    expect((await call(page.request, settingsPath, "PATCH", { role: "STAFF", menuKey: "/pos", enabled: true })).status()).toBe(200);
  } finally { await context.close(); }
});
