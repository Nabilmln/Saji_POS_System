import { randomUUID } from "node:crypto";
import { test, expect, call, signIn } from "./fixtures";

test("owner can promote a server to cashier while the serving role stays out of orders and money", async ({ page, browser, data }) => {
  await signIn(page, "admin");
  const email = `server-${randomUUID()}@example.test`;
  const password = "server-test-password";
  const displayName = `Saji Staff ${randomUUID().slice(0, 8)}`;
  const created = await call(page.request, "/admin/staff", "POST", {
    email, password, displayName, role: "STAFF", phone: "08123456789", address: "Jalan Saji 12",
  });
  expect(created.status()).toBe(201);
  expect((await call(page.request, "/admin/menu-access", "PATCH", { role: "STAFF", menuKey: "/pos", enabled: true })).status()).toBe(403);
  const { userId } = (await created.json()).data;
  data.staffIds.push(userId);
  const clientRequestKey = randomUUID();
  const orderResponse = await call(page.request, `/staff/tables/${data.tableId}/orders`, "POST", {
    clientRequestKey, customerName: "Serving Demo", items: [{ menuItemId: data.menuId, quantity: 1 }],
  }, clientRequestKey);
  await expect(orderResponse).toBeOK();
  const { orderId, sessionId } = (await orderResponse.json()).data;
  expect((await call(page.request, `/staff/orders/${orderId}/confirm`, "POST", {})).status()).toBe(200);

  const context = await browser.newContext();
  try {
    const staff = await context.newPage();
    await staff.goto("/login");
    await staff.getByLabel("Email", { exact: true }).fill(email);
    await staff.getByLabel("Kata sandi", { exact: true }).fill(password);
    await staff.getByRole("button", { name: "Masuk", exact: true }).click();
    await expect(staff).toHaveURL(/\/pos\/serving$/);
    const dish = staff.getByRole("row").filter({ hasText: data.menuName });
    await expect(dish).toBeVisible();
    await expect(staff.locator(".staff-sidebar a")).toHaveCount(2);
    expect((await call(staff.request, `/staff/tables/${data.tableId}/orders`, "POST", {})).status()).toBe(403);
    expect((await call(staff.request, `/staff/orders/${orderId}/confirm`, "POST", {})).status()).toBe(403);
    expect((await call(staff.request, `/staff/table-sessions/${sessionId}/bill`)).status()).toBe(403);
    expect((await call(staff.request, `/staff/table-sessions/${sessionId}/payments`, "POST", {})).status()).toBe(403);
    expect((await call(staff.request, "/staff/payments")).status()).toBe(403);

    await dish.getByRole("button", { name: "Tandai sudah disajikan" }).click();
    await expect(dish).toHaveCount(0);
    await staff.goto("/pos/attendance");
    await staff.getByRole("button", { name: "Catat masuk", exact: true }).click();
    await staff.getByRole("button", { name: "Catat keluar", exact: true }).click();
    await expect(staff.getByText("Shift selesai", { exact: true })).toBeVisible();

    await page.goto("/admin/staff");
    const employee = page.getByRole("row").filter({ hasText: displayName });
    await expect(employee).toContainText("08123456789");
    await expect(employee).toContainText("Jalan Saji 12");
    await employee.getByRole("button", { name: "Edit", exact: true }).click();
    await page.getByRole("combobox", { name: "Peran", exact: true }).click();
    await page.getByRole("option", { name: "Kasir", exact: true }).click();
    await page.getByRole("button", { name: "Simpan pengguna", exact: true }).click();
    await expect(employee).toContainText("Kasir");
    expect((await call(staff.request, `/staff/table-sessions/${sessionId}/bill`)).status()).toBe(200);
    await staff.goto("/pos");
    await expect(staff.getByRole("heading", { name: "Ringkasan meja", exact: true })).toBeVisible();
  } finally { await context.close(); }
});

test("monthly attendance displays actual WIB punches and recorded absence counts", async ({ page, data }) => {
  await signIn(page, "admin");
  const created = await call(page.request, "/admin/staff", "POST", {
    email: `attendance-${randomUUID()}@example.test`, password: "attendance-test-password", displayName: "Attendance Demo", role: "STAFF",
  });
  expect(created.status()).toBe(201);
  const { userId } = (await created.json()).data;
  data.staffIds.push(userId);
  await data.pool.query(`INSERT INTO staff_attendance (user_id, shift_date, status, clock_in_at, clock_out_at)
    VALUES ($1, '2025-11-10', 'PRESENT', '2025-11-10T02:00:00Z', '2025-11-10T10:00:00Z')`, [userId]);
  const absence = await call(page.request, "/admin/attendance", "POST", { userId, shiftDate: "2025-11-11", status: "ABSENT" });
  expect(absence.status()).toBe(201);
  expect((await absence.json()).data.clockInAt).toBeNull();
  expect((await call(page.request, "/admin/attendance", "POST", { userId, shiftDate: "2025-11-11", status: "ABSENT" })).status()).toBe(409);

  await page.goto("/admin/attendance");
  await page.getByRole("button", { name: "English", exact: true }).click();
  await page.getByLabel("Report month", { exact: true }).fill("2025-11");
  await page.getByRole("button", { name: "Show report", exact: true }).click();
  const member = page.getByRole("row").filter({ hasText: "Attendance Demo" });
  await expect(member.getByRole("cell")).toHaveText(["Staff", "1", "1", "1", "View details"]);
  await member.getByRole("button", { name: "View attendance for Attendance Demo" }).click();
  const history = page.getByRole("table", { name: "Team attendance history" });
  await expect(history).toContainText("09:00 WIB");
  await expect(history).toContainText("17:00 WIB");
  await expect(history.getByRole("row").filter({ hasText: "Absent" }).getByRole("cell")).toHaveText(["—", "—", "Absent", "—"]);
});
