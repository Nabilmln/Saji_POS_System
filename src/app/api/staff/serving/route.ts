import { and, asc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { diningTables, orderItems, orders, tableSessions } from "@/db/schema";
import { apiSuccess } from "@/lib/api-response";
import { requireMenuAccess } from "@/lib/auth/guards";

export async function GET(request: Request) {
  const staff = await requireMenuAccess(request, "/pos/serving");
  if (staff instanceof Response) return staff;

  const items = await db.select({
    id: orderItems.id,
    tableNumber: diningTables.tableNumber,
    menuName: orderItems.menuNameSnapshot,
    quantity: orderItems.quantity,
    note: orderItems.customerNote,
    orderNote: orders.note,
  }).from(orderItems)
    .innerJoin(orders, eq(orderItems.orderId, orders.id))
    .innerJoin(tableSessions, eq(orders.sessionId, tableSessions.id))
    .innerJoin(diningTables, eq(tableSessions.tableId, diningTables.id))
    .where(and(eq(orders.status, "PREPARING"), isNull(orders.voidedAt),
      isNull(orderItems.voidedAt), isNull(orderItems.servedAt), isNull(tableSessions.closedAt)))
    .orderBy(asc(orders.acceptedAt), asc(orders.id), asc(orderItems.id));

  return apiSuccess(items);
}
