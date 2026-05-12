import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { restoreCategory } from '@/lib/db/queries/categories';

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ categoryId: string }> }
) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { categoryId } = await params;
  const category = await restoreCategory(categoryId);
  if (!category) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json(category);
}
