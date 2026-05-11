import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { updateReport } from '@/lib/db/queries/report-editor';
import { z } from 'zod';

const patchSchema = z.object({
  totalHours: z.number().int().positive().optional(),
  status: z.enum(['To Do', 'Done']).optional(),
});

export async function PATCH(req: Request, { params }: { params: Promise<{ reportId: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { reportId } = await params;
  const body = await req.json();
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'Invalid input' }, { status: 400 });

  const report = await updateReport(reportId, parsed.data);
  return NextResponse.json(report);
}
