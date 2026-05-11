import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { deleteCustomCategory } from '@/lib/db/queries/report-editor';

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ categoryId: string }> }
) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { categoryId } = await params;
  await deleteCustomCategory(categoryId);
  return new NextResponse(null, { status: 204 });
}
