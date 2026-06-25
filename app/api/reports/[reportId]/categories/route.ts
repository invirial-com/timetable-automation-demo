import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { bulkUpdateCategories, addCustomCategory } from '@/lib/db/queries/report-editor';
import { z } from 'zod';

const bulkUpdateSchema = z.object({
  categories: z.array(
    z.object({
      id: z.string().uuid(),
      hours: z.number().min(0),
      isActive: z.boolean(),
    })
  ),
});

const MAX_CATEGORY_NAME_LENGTH = 200;

const addCustomSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Category name is required.')
    .max(
      MAX_CATEGORY_NAME_LENGTH,
      `Category name must be ${MAX_CATEGORY_NAME_LENGTH} characters or fewer.`
    ),
});

export async function PUT(req: Request, { params }: { params: Promise<{ reportId: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await req.json();
  const parsed = bulkUpdateSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'Invalid input' }, { status: 400 });

  await bulkUpdateCategories(parsed.data.categories);
  return new NextResponse(null, { status: 204 });
}

export async function POST(req: Request, { params }: { params: Promise<{ reportId: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { reportId } = await params;
  const body = await req.json();
  const parsed = addCustomSchema.safeParse(body);
  if (!parsed.success)
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid input', code: 'invalid_input' },
      { status: 400 }
    );

  const cat = await addCustomCategory(reportId, parsed.data.name);
  return NextResponse.json(cat, { status: 201 });
}
