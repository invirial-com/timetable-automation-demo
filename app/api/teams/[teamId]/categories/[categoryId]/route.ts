import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { updateCategory, softDeleteCategory } from '@/lib/db/queries/categories';
import { z } from 'zod';

const MAX_CATEGORY_NAME_LENGTH = 200;

const updateCategorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Category name is required.')
    .max(
      MAX_CATEGORY_NAME_LENGTH,
      `Category name must be ${MAX_CATEGORY_NAME_LENGTH} characters or fewer.`
    ),
});

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ categoryId: string }> }
) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { categoryId } = await params;
  const body = await req.json();
  const parsed = updateCategorySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid input', code: 'invalid_input' },
      { status: 400 }
    );
  }

  const category = await updateCategory(categoryId, parsed.data.name);
  return NextResponse.json(category);
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ categoryId: string }> }
) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { categoryId } = await params;
  await softDeleteCategory(categoryId);
  return new NextResponse(null, { status: 204 });
}
