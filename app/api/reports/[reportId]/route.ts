import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';
import { reports, reportCategories } from '@/lib/db/schema';
import { eq } from 'drizzle-orm';
import { z } from 'zod';

const patchSchema = z.object({
  totalHours: z.number().positive().optional(),
});

export async function PATCH(req: Request, { params }: { params: Promise<{ reportId: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { reportId } = await params;
  const body = await req.json();
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'Invalid input' }, { status: 400 });

  const updated = await db.transaction(async tx => {
    if (parsed.data.totalHours !== undefined) {
      await tx
        .update(reports)
        .set({ totalHours: parsed.data.totalHours, updatedAt: new Date() })
        .where(eq(reports.id, reportId));
    }

    const [report] = await tx.select().from(reports).where(eq(reports.id, reportId));
    if (!report) throw new Error('Report not found');

    // Server-side status recompute from current category state.
    const cats = await tx
      .select()
      .from(reportCategories)
      .where(eq(reportCategories.reportId, reportId));
    const activeSum =
      Math.round(cats.filter(c => c.isActive).reduce((s, c) => s + c.hours, 0) * 10) / 10;
    const newStatus: 'To Do' | 'Done' =
      Math.abs(activeSum - report.totalHours) <= 0.05 ? 'Done' : 'To Do';

    if (newStatus !== report.status) {
      const [refreshed] = await tx
        .update(reports)
        .set({ status: newStatus, updatedAt: new Date() })
        .where(eq(reports.id, reportId))
        .returning();
      return refreshed;
    }
    return report;
  });

  return NextResponse.json(updated);
}
