import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { categories, diningTables, menuItems, orderItems, orders, reservations, tableSessions } from "@/db/schema";
import { apiError, apiSuccess, apiValidationError } from "@/lib/api-response";
import { requireMenuAccess } from "@/lib/auth/guards";
import { manualOrderFingerprint } from "@/lib/checkout";
import { manualOrderSchema } from "@/lib/contracts";

export async function POST(request: Request, context: { params: Promise<{ tableId: string }> }) {
  const staff = await requireMenuAccess(request, "/pos");
  if (staff instanceof Response) return staff;
  const { tableId } = await context.params;
  if (!z.uuid().safeParse(tableId).success) return apiError(404, "TABLE_NOT_FOUND", "Table not found");
  let input: unknown;
  try { input = await request.json(); } catch { return apiError(400, "INVALID_JSON", "Expected a JSON request body"); }
  const parsed = manualOrderSchema.safeParse(input);
  if (!parsed.success) return apiValidationError(parsed.error);
  const body = parsed.data;
  const key = request.headers.get("idempotency-key");
  if (!key || !z.uuid().safeParse(key).success || key.toLowerCase() !== body.clientRequestKey.toLowerCase()) {
    return apiError(422, "VALIDATION_ERROR", "Idempotency-Key must match clientRequestKey");
  }
  try {
    return await db.transaction(async (tx) => {
      const [table] = await tx.select().from(diningTables)
        .where(and(eq(diningTables.id, tableId), eq(diningTables.isActive, true))).for("update");
      if (!table) return apiError(404, "TABLE_NOT_FOUND", "Table not found");
      const fingerprint = manualOrderFingerprint(tableId, body);
      const [existing] = await tx.select().from(orders).where(eq(orders.clientRequestKey, body.clientRequestKey));
      if (existing) {
        if (existing.requestFingerprint !== fingerprint) {
          return apiError(409, "IDEMPOTENCY_KEY_REUSED", "Use a new key for a different order");
        }
        const saved = await tx.select().from(orderItems).where(eq(orderItems.orderId, existing.id))
          .orderBy(asc(orderItems.menuItemId));
        return apiSuccess(orderData(existing, saved, table.tableNumber));
      }
      if (table.status === "RESERVED") return apiError(409, "TABLE_RESERVED", "Check in this table first");
      const menuIds = body.items.map((item) => item.menuItemId.toLowerCase());
      const available = await tx.select({
        id: menuItems.id, name: menuItems.name, priceIdr: menuItems.priceIdr,
      }).from(menuItems).innerJoin(categories, eq(menuItems.categoryId, categories.id))
        .where(and(inArray(menuItems.id, menuIds), eq(menuItems.isAvailable, true),
          isNull(menuItems.archivedAt), eq(categories.isActive, true), isNull(categories.deletedAt))).for("share");
      if (available.length !== body.items.length) {
        return apiError(409, "MENU_UNAVAILABLE", "Refresh the menu and remove unavailable items");
      }
      const menuById = new Map(available.map((item) => [item.id, item]));
      const total = body.items.reduce((sum, item) =>
        sum + menuById.get(item.menuItemId.toLowerCase())!.priceIdr * BigInt(item.quantity), 0n);
      if (total > 9_000_000_000_000_000n) {
        return apiError(422, "ORDER_TOTAL_TOO_LARGE", "Order total exceeds the supported amount");
      }
      let sessionId: string;
      let existingCustomerName = "";

      const [activeSession] = await tx.select({ id: tableSessions.id }).from(tableSessions)
        .where(and(eq(tableSessions.tableId, tableId), isNull(tableSessions.closedAt))).for("update");

      if (activeSession) {
        sessionId = activeSession.id;
        if (table.status !== "OCCUPIED") {
          await tx.update(diningTables).set({ status: "OCCUPIED", updatedAt: new Date() })
            .where(eq(diningTables.id, tableId));
        }
        const [prevOrder] = await tx.select({ customerName: orders.customerName })
          .from(orders)
          .where(eq(orders.sessionId, sessionId))
          .orderBy(asc(orders.createdAt))
          .limit(1);
        if (prevOrder) {
          existingCustomerName = prevOrder.customerName;
        } else {
          const [res] = await tx.select({ customerName: reservations.customerName })
            .from(reservations)
            .where(and(eq(reservations.tableId, tableId), eq(reservations.status, "CHECKED_IN")))
            .orderBy(desc(reservations.updatedAt))
            .limit(1);
          if (res) {
            existingCustomerName = res.customerName;
          }
        }
      } else {
        if (table.status === "OCCUPIED") {
          return apiError(409, "SESSION_NOT_ACTIVE", "Table has no active session");
        }
        if (!body.customerName || !body.customerName.trim()) {
          return apiError(422, "VALIDATION_ERROR", "Customer name is required for new session");
        }
        const [session] = await tx.insert(tableSessions).values({
          tableId, openedByUserId: staff.userId,
        }).returning({ id: tableSessions.id });
        sessionId = session.id;
        await tx.update(diningTables).set({ status: "OCCUPIED", updatedAt: new Date() })
          .where(eq(diningTables.id, tableId));
      }

      const finalCustomerName = body.customerName?.trim() || existingCustomerName || "Kasir";
      const [order] = await tx.insert(orders).values({
        sessionId, customerName: finalCustomerName, source: "MANUAL",
        createdByUserId: staff.userId, note: body.note || null,
        clientRequestKey: body.clientRequestKey, requestFingerprint: fingerprint,
      }).returning();
      const saved = await tx.insert(orderItems).values(body.items.map((item) => ({
        orderId: order.id, menuItemId: item.menuItemId,
        menuNameSnapshot: menuById.get(item.menuItemId.toLowerCase())!.name,
        unitPriceIdr: menuById.get(item.menuItemId.toLowerCase())!.priceIdr,
        quantity: item.quantity, customerNote: item.note || null,
      }))).returning();
      await tx.update(tableSessions).set({ billRevision: sql`${tableSessions.billRevision} + 1` })
        .where(eq(tableSessions.id, sessionId));
      return apiSuccess(orderData(order, saved, table.tableNumber), 201);
    });
  } catch (error) {
    const pg = error as { code?: string; constraint?: string; cause?: { code?: string; constraint?: string } };
    const code = pg.code ?? pg.cause?.code;
    const constraint = pg.constraint ?? pg.cause?.constraint;
    if (code === "23505") {
      if (constraint === "orders_client_request_key_key" || !constraint) {
        return apiError(409, "IDEMPOTENCY_KEY_REUSED", "Use a new key for a different order");
      }
    }
    throw error;
  }
}

function orderData(order: typeof orders.$inferSelect, items: (typeof orderItems.$inferSelect)[], tableNumber: string) {
  return {
    orderId: order.id, sessionId: order.sessionId, tableNumber,
    customerName: order.customerName, source: "MANUAL", status: "PENDING",
    items: items.sort((a, b) => (a.menuItemId ?? "").localeCompare(b.menuItemId ?? "")).map((item) => ({
      id: item.id, menuName: item.menuNameSnapshot, quantity: item.quantity,
      unitPriceIdr: item.unitPriceIdr.toString(),
      lineTotalIdr: (item.unitPriceIdr * BigInt(item.quantity)).toString(),
      served: false,
    })),
    createdAt: order.createdAt,
  };
}
