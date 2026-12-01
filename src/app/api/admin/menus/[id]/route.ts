import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { categories, menuItems } from "@/db/schema";
import { apiError, apiSuccess } from "@/lib/api-response";
import { requireMenuAccess } from "@/lib/auth/guards";
import { checkMenuPhoto } from "@/lib/menu-photo-cleanup";
import { menuData, menuPatchSchema, missingCategory, parseBody, parseId } from "@/lib/admin/master-data";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: Context) {
  const admin = await requireMenuAccess(request, "/admin/menus");
  if (admin instanceof Response) return admin;
  const id = parseId((await context.params).id);
  if (id instanceof Response) return id;
  const [item] = await db.select().from(menuItems).where(eq(menuItems.id, id));
  return item ? apiSuccess(menuData(item)) : apiError(404, "MENU_NOT_FOUND", "Menu item not found");
}

export async function PATCH(request: Request, context: Context) {
  const admin = await requireMenuAccess(request, "/admin/menus");
  if (admin instanceof Response) return admin;
  const id = parseId((await context.params).id);
  if (id instanceof Response) return id;
  const body = await parseBody(request, menuPatchSchema);
  if (body instanceof Response) return body;
  try {
    return await db.transaction(async (tx) => {
      if (body.imageUrl !== undefined) {
        const imageError = await checkMenuPhoto(tx, body.imageUrl, new URL(request.url).origin);
        if (imageError) return imageError;
      }
      if (body.categoryId !== undefined) {
        const [category] = await tx.select({ id: categories.id }).from(categories)
          .where(and(eq(categories.id, body.categoryId), isNull(categories.deletedAt))).for("share");
        if (!category) return apiError(422, "CATEGORY_NOT_FOUND", "Choose an existing category");
      }
      const { priceIdr, ...rest } = body;
      const [item] = await tx.update(menuItems).set({
        ...rest, ...(priceIdr === undefined ? {} : { priceIdr: BigInt(priceIdr) }), updatedAt: new Date(),
      }).where(and(eq(menuItems.id, id), isNull(menuItems.archivedAt))).returning();
      return item ? apiSuccess(menuData(item)) : apiError(404, "MENU_NOT_FOUND", "Menu item not found");
    });
  } catch (error) {
    return missingCategory(error);
  }
}

export async function DELETE(request: Request, context: Context) {
  const admin = await requireMenuAccess(request, "/admin/menus");
  if (admin instanceof Response) return admin;
  const id = parseId((await context.params).id);
  if (id instanceof Response) return id;
  const [item] = await db.update(menuItems).set({
    archivedAt: new Date(), isAvailable: false, updatedAt: new Date(),
  }).where(and(eq(menuItems.id, id), isNull(menuItems.archivedAt)))
    .returning({ archivedAt: menuItems.archivedAt });
  return item ? apiSuccess(item) : apiError(404, "MENU_NOT_FOUND", "Menu item not found");
}
