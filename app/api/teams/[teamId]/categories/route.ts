import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { createCategory } from '@/lib/db/queries/categories';
import { z } from 'zod';

const MAX_CATEGORY_NAME_LENGTH = 200;

const createCategorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Category name is required.')
    .max(
      MAX_CATEGORY_NAME_LENGTH,
      `Category name must be ${MAX_CATEGORY_NAME_LENGTH} characters or fewer.`
    ),
});

export async function POST(req: Request, { params }: { params: Promise<{ teamId: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { teamId } = await params;
  const body = await req.json();
  const parsed = createCategorySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid input', code: 'invalid_input' },
      { status: 400 }
    );
  }

  const category = await createCategory(teamId, parsed.data.name);
  return NextResponse.json(category, { status: 201 });
}
