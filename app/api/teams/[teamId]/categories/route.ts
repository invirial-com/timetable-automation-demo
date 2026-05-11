import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { createCategory } from '@/lib/db/queries/categories';
import { z } from 'zod';

const createCategorySchema = z.object({
  name: z.string().min(1).max(100),
});

export async function POST(req: Request, { params }: { params: Promise<{ teamId: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { teamId } = await params;
  const body = await req.json();
  const parsed = createCategorySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid input' }, { status: 400 });
  }

  const category = await createCategory(teamId, parsed.data.name);
  return NextResponse.json(category, { status: 201 });
}
