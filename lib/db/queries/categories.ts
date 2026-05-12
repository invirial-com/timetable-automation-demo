import { db } from '@/lib/db';
import { teamCategories } from '@/lib/db/schema';
import { eq } from 'drizzle-orm';

export async function createCategory(teamId: string, name: string) {
  const [category] = await db.insert(teamCategories).values({ teamId, name }).returning();
  return category;
}

export async function updateCategory(id: string, name: string) {
  const [category] = await db
    .update(teamCategories)
    .set({ name, updatedAt: new Date() })
    .where(eq(teamCategories.id, id))
    .returning();
  return category;
}

export async function softDeleteCategory(id: string) {
  await db
    .update(teamCategories)
    .set({ deletedAt: new Date(), updatedAt: new Date() })
    .where(eq(teamCategories.id, id));
}

export async function restoreCategory(id: string) {
  const [category] = await db
    .update(teamCategories)
    .set({ deletedAt: null, updatedAt: new Date() })
    .where(eq(teamCategories.id, id))
    .returning();
  return category;
}
