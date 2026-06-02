import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';
import { reports, reportCategories, teammateMonthlyHours } from '@/lib/db/schema';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';

const bodySchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/),
  hours: z.number().positive(),
});

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ teammateId: string }> }
) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { teammateId } = await params;
  const body = await req.json();
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid input' }, { status: 400 });
  }
  const { month, hours } = parsed.data;
  const rounded = Math.round(hours * 100) / 100;

  const result = await db.transaction(async tx => {
    // Upsert teammate_monthly_hours
    const [existing] = await tx
      .select({ id: teammateMonthlyHours.id })
      .from(teammateMonthlyHours)
      .where(
        and(
          eq(teammateMonthlyHours.teammateId, teammateId),
          eq(teammateMonthlyHours.month, month)
        )
      )
      .limit(1);

    if (existing) {
      await tx
        .update(teammateMonthlyHours)
        .set({ hours: rounded, updatedAt: new Date() })
        .where(eq(teammateMonthlyHours.id, existing.id));
    } else {
      await tx
        .insert(teammateMonthlyHours)
        .values({ teammateId, month, hours: rounded });
    }

    // If a report exists for this teammate+month, propagate totalHours and
    // recompute status from existing category sums.
    const [report] = await tx
      .select()
      .from(reports)
      .where(and(eq(reports.teammateId, teammateId), eq(reports.month, month)))
      .limit(1);

    if (report) {
      await tx
        .update(reports)
        .set({ totalHours: rounded, updatedAt: new Date() })
        .where(eq(reports.id, report.id));

      const cats = await tx
        .select()
        .from(reportCategories)
        .where(eq(reportCategories.reportId, report.id));
      const activeSum =
        Math.round(cats.filter(c => c.isActive).reduce((s, c) => s + c.hours, 0) * 100) / 100;
      const newStatus: 'To Do' | 'Done' =
        Math.abs(activeSum - rounded) <= 0.005 ? 'Done' : 'To Do';
      if (newStatus !== report.status) {
        await tx
          .update(reports)
          .set({ status: newStatus, updatedAt: new Date() })
          .where(eq(reports.id, report.id));
      }
      return { hours: rounded, reportStatus: newStatus };
    }

    return { hours: rounded, reportStatus: null };
  });

  return NextResponse.json(result);
}
