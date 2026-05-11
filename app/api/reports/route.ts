import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { createReport, getReportWithCategories } from '@/lib/db/queries/report-editor';
import { z } from 'zod';

const createReportSchema = z.object({
  teammateId: z.string().uuid(),
  month: z.string().regex(/^\d{4}-\d{2}$/),
});

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await req.json();
  const parsed = createReportSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'Invalid input' }, { status: 400 });

  const { teammateId, month } = parsed.data;

  // Prevent duplicate reports
  const existing = await getReportWithCategories(teammateId, month);
  if (existing) return NextResponse.json(existing, { status: 200 });

  const report = await createReport(teammateId, month);
  return NextResponse.json(report, { status: 201 });
}
