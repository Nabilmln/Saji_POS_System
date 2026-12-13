import { and, eq, gte, isNull, lt, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { categories, menuItems, orderItems, orders, payments } from "@/db/schema";
import { reportBounds } from "@/lib/admin/report-range";
import { apiError, apiSuccess, apiValidationError } from "@/lib/api-response";
import { requireMenuAccess } from "@/lib/auth/guards";

const querySchema = z.strictObject({
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
});

const BEVERAGE_CATEGORY_PATTERN = /minum|drink|beverage|kopi|coffee|teh|tea|jus|juice|\bes\b/i;

export async function GET(request: Request) {
  const staff = await requireMenuAccess(request, "/pos/transactions");
  if (staff instanceof Response) return staff;

  const parsed = querySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return apiValidationError(parsed.error);
  const { from, to } = parsed.data;
  if (from && to && (from > to || Date.parse(to) - Date.parse(from) > 366 * 86_400_000)) {
    return apiError(422, "VALIDATION_ERROR", "Date range must be at most 366 days");
  }

  const { start: fromDate, end: toDate } = reportBounds(from, to);
  const dateFilter = and(
    fromDate ? gte(payments.paidAt, fromDate) : undefined,
    toDate ? lt(payments.paidAt, toDate) : undefined,
  );

  const [[totals], itemBreakdown] = await Promise.all([
    db
      .select({
        totalSalesIdr: sql<string>`coalesce(sum(${payments.grandTotalIdr}), 0)::text`,
        transactionCount: sql<number>`count(*)::int`,
      })
      .from(payments)
      .where(dateFilter),
    db
      .select({
        categoryName: categories.name,
        quantity: sql<number>`coalesce(sum(${orderItems.quantity}), 0)::int`,
      })
      .from(payments)
      .innerJoin(orders, eq(payments.sessionId, orders.sessionId))
      .innerJoin(orderItems, eq(orders.id, orderItems.orderId))
      .innerJoin(menuItems, eq(orderItems.menuItemId, menuItems.id))
      .innerJoin(categories, eq(menuItems.categoryId, categories.id))
      .where(and(dateFilter, isNull(orderItems.voidedAt)))
      .groupBy(categories.name),
  ]);

  let foodQty = 0;
  let beverageQty = 0;
  for (const row of itemBreakdown) {
    if (BEVERAGE_CATEGORY_PATTERN.test(row.categoryName)) {
      beverageQty += row.quantity;
    } else {
      foodQty += row.quantity;
    }
  }

  return apiSuccess({
    totalSalesIdr: totals?.totalSalesIdr ?? "0",
    transactionCount: totals?.transactionCount ?? 0,
    foodQty,
    beverageQty,
    totalQty: foodQty + beverageQty,
  });
}
