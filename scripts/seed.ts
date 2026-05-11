import { db } from '@/lib/db';
import {
  teams,
  teamCategories,
  teammates,
  monthlyDefaults,
  reports,
  reportCategories,
} from '@/lib/db/schema';

async function seed() {
  try {
    console.log('Seeding database...');

    // Clear existing data
    await db.delete(reportCategories);
    await db.delete(reports);
    await db.delete(teammates);
    await db.delete(teamCategories);
    await db.delete(teams);
    await db.delete(monthlyDefaults);

    // Create teams
    const team1 = await db
      .insert(teams)
      .values({
        name: 'Development',
      })
      .returning();

    const team2 = await db
      .insert(teams)
      .values({
        name: 'Design',
      })
      .returning();

    // Create team categories
    const devComm = await db
      .insert(teamCategories)
      .values({
        teamId: team1[0].id,
        name: 'Communication',
      })
      .returning();

    const devEdu = await db
      .insert(teamCategories)
      .values({
        teamId: team1[0].id,
        name: 'Education',
      })
      .returning();

    const devInv = await db
      .insert(teamCategories)
      .values({
        teamId: team1[0].id,
        name: 'Investigation',
      })
      .returning();

    const designComm = await db
      .insert(teamCategories)
      .values({
        teamId: team2[0].id,
        name: 'Communication',
      })
      .returning();

    const designRes = await db
      .insert(teamCategories)
      .values({
        teamId: team2[0].id,
        name: 'Research',
      })
      .returning();

    // Create teammates
    const teammate1 = await db
      .insert(teammates)
      .values({
        firstName: 'Alice',
        lastName: 'Johnson',
        email: 'alice@example.com',
        teamId: team1[0].id,
        isActive: true,
      })
      .returning();

    const teammate2 = await db
      .insert(teammates)
      .values({
        firstName: 'Bob',
        lastName: 'Smith',
        email: 'bob@example.com',
        teamId: team1[0].id,
        isActive: true,
      })
      .returning();

    const teammate3 = await db
      .insert(teammates)
      .values({
        firstName: 'Carol',
        lastName: 'Williams',
        email: 'carol@example.com',
        teamId: team2[0].id,
        isActive: true,
      })
      .returning();

    // Create monthly defaults
    await db.insert(monthlyDefaults).values({
      month: '2026-05',
      defaultHours: 160,
    });

    // Create sample reports
    const report1 = await db
      .insert(reports)
      .values({
        teammateId: teammate1[0].id,
        month: '2026-05',
        totalHours: 160,
        status: 'To Do',
        teammateName: 'Alice Johnson',
        teamName: 'Development',
      })
      .returning();

    const report2 = await db
      .insert(reports)
      .values({
        teammateId: teammate2[0].id,
        month: '2026-05',
        totalHours: 160,
        status: 'To Do',
        teammateName: 'Bob Smith',
        teamName: 'Development',
      })
      .returning();

    // Create report categories for sample reports
    await db.insert(reportCategories).values({
      reportId: report1[0].id,
      name: 'Communication',
      hours: 40,
      isActive: true,
      source: 'team_default',
      teamCategoryId: devComm[0].id,
    });

    await db.insert(reportCategories).values({
      reportId: report1[0].id,
      name: 'Education',
      hours: 30,
      isActive: true,
      source: 'team_default',
      teamCategoryId: devEdu[0].id,
    });

    await db.insert(reportCategories).values({
      reportId: report1[0].id,
      name: 'Investigation',
      hours: 90,
      isActive: true,
      source: 'team_default',
      teamCategoryId: devInv[0].id,
    });

    console.log('✓ Database seeded successfully!');
    console.log('  Teams: 2 (Development, Design)');
    console.log('  Teammates: 3 (Alice, Bob, Carol)');
    console.log('  Sample reports: 2 (To Do status)');
    process.exit(0);
  } catch (error) {
    console.error('✗ Seed failed:', error);
    process.exit(1);
  }
}

seed();
