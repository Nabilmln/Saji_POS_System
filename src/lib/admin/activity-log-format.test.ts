import { describe, expect, it } from "vitest";
import {
  formatActionLabel,
  formatActivitySummary,
  formatActorDisplay,
  formatEntityLabel,
  type ActivityLogItem,
} from "./activity-log-format";

const identity = (text: string) => text;

function makeLog(overrides: Partial<ActivityLogItem>): ActivityLogItem {
  return {
    id: "log-1",
    actorType: "STAFF",
    actorName: "Owner Saji",
    actorEmail: "owner@example.test",
    action: "STAFF_UPDATED",
    entityType: "STAFF_PROFILE",
    entityId: "user-1",
    tableNumber: null,
    targetName: "Budi Santoso",
    reason: null,
    details: {},
    createdAt: "2026-12-10T03:00:00Z",
    ...overrides,
  };
}

describe("activity-log-format", () => {
  it("translates technical action and entity codes into readable labels", () => {
    expect(formatActionLabel("STAFF_UPDATED", identity)).toBe("Mengubah data pengguna");
    expect(formatActionLabel("SESSION_PAID", identity)).toBe("Menyelesaikan pembayaran");
    expect(formatEntityLabel("STAFF_PROFILE", identity)).toBe("Pengguna");
    expect(formatEntityLabel("TABLE_SESSION", identity)).toBe("Sesi Meja");
  });

  it("formats staff updates without raw JSON", () => {
    const summary = formatActivitySummary(
      makeLog({
        action: "STAFF_UPDATED",
        details: {
          before: { displayName: "Budi", role: "STAFF", isActive: true },
          after: { displayName: "Budi", role: "CASHIER", isActive: false },
        },
      }),
      identity,
      "id",
    );
    expect(summary).toBe("Budi Santoso · Peran: Staf → Kasir · Akses Sistem: Aktif → Dicabut");
    expect(summary).not.toContain("{");
  });

  it("formats menu access updates and payments cleanly", () => {
    const menuSummary = formatActivitySummary(
      makeLog({
        action: "USER_MENU_ACCESS_UPDATED",
        details: { role: "CASHIER", menuKey: "/pos/reservations", enabled: true },
      }),
      identity,
      "id",
    );
    expect(menuSummary).toBe("Budi Santoso · Reservasi: Diaktifkan");

    const paymentSummary = formatActivitySummary(
      makeLog({
        action: "SESSION_PAID",
        entityType: "PAYMENT",
        tableNumber: "4",
        targetName: null,
        details: { grandTotalIdr: "50000", cashReceivedIdr: "100000" },
      }),
      identity,
      "id",
    );
    expect(paymentSummary).toBe("Meja 4 · Total: Rp 50.000 · Tunai: Rp 100.000");
  });

  it("falls back to email or actor type when actor name is missing", () => {
    expect(formatActorDisplay({ actorName: "Rina", actorEmail: "rina@example.test", actorType: "STAFF" }, identity)).toEqual({
      primary: "Rina",
      secondary: "rina@example.test",
    });
    expect(formatActorDisplay({ actorName: null, actorEmail: "rina@example.test", actorType: "STAFF" }, identity)).toEqual({
      primary: "rina@example.test",
      secondary: null,
    });
    expect(formatActorDisplay({ actorName: null, actorEmail: null, actorType: "CUSTOMER" }, identity)).toEqual({
      primary: "Pelanggan",
      secondary: null,
    });
  });
});
