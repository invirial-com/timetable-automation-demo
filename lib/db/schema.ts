import {
  pgTable,
  text,
  serial,
  timestamp,
  integer,
  numeric,
  boolean,
  jsonb,
  uuid,
  pgEnum,
} from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';

// Enums
export const reportStatusEnum = pgEnum('report_status', ['To Do', 'Done']);
export const reportCategorySourceEnum = pgEnum('report_category_source', [
  'team_default',
  'custom',
  'jira_project',
]);
export const authOtpPurposeEnum = pgEnum('auth_otp_purpose', ['login', 'signup']);

// Auth: Users (login accounts, separate from teammates)
export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  passwordHash: text('password_hash').notNull(),
  emailVerifiedAt: timestamp('email_verified_at'),
  lastLoginAt: timestamp('last_login_at'),
  // Set when an inviter recorded against this account. Null for the bootstrap user.
  invitedByUserId: uuid('invited_by_user_id'),
  // Null = active. Non-null = disabled at that time (login + sessions are blocked).
  disabledAt: timestamp('disabled_at'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

// Auth: Invites (only @invirial.com emails; any logged-in user can issue)
export const invites = pgTable('invites', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: text('email').notNull(),
  tokenHash: text('token_hash').notNull(),
  invitedByUserId: uuid('invited_by_user_id')
    .notNull()
    .references(() => users.id),
  expiresAt: timestamp('expires_at').notNull(),
  consumedAt: timestamp('consumed_at'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

// Auth: One-time codes (login 2FA + signup email verification)
export const authOtps = pgTable('auth_otps', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  purpose: authOtpPurposeEnum('purpose').notNull(),
  codeHash: text('code_hash').notNull(),
  attempts: integer('attempts').notNull().default(0),
  expiresAt: timestamp('expires_at').notNull(),
  consumedAt: timestamp('consumed_at'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

// Auth: Password reset tokens (magic link — one active token per request)
export const passwordResets = pgTable('password_resets', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  tokenHash: text('token_hash').notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  consumedAt: timestamp('consumed_at'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

// Teams table
export const teams = pgTable('teams', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
  deletedAt: timestamp('deleted_at'),
});

// Team Categories table
export const teamCategories = pgTable('team_categories', {
  id: uuid('id').primaryKey().defaultRandom(),
  teamId: uuid('team_id')
    .notNull()
    .references(() => teams.id),
  name: text('name').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
  deletedAt: timestamp('deleted_at'),
});

// Teammates table
export const teammates = pgTable('teammates', {
  id: uuid('id').primaryKey().defaultRandom(),
  firstName: text('first_name').notNull(),
  lastName: text('last_name').notNull(),
  email: text('email').notNull().unique(),
  teamId: uuid('team_id')
    .notNull()
    .references(() => teams.id),
  isActive: boolean('is_active').notNull().default(true),
  roles: jsonb('roles'), // For future multi-role support (v2+)
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
  deletedAt: timestamp('deleted_at'),
});

// Monthly Defaults table
export const monthlyDefaults = pgTable('monthly_defaults', {
  id: uuid('id').primaryKey().defaultRandom(),
  month: text('month').notNull().unique(), // YYYY-MM format
  defaultHours: numeric('default_hours', { precision: 6, scale: 2, mode: 'number' }).notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

// Teammate Monthly Hours Override table
export const teammateMonthlyHours = pgTable('teammate_monthly_hours', {
  id: uuid('id').primaryKey().defaultRandom(),
  teammateId: uuid('teammate_id')
    .notNull()
    .references(() => teammates.id),
  month: text('month').notNull(), // YYYY-MM format
  hours: numeric('hours', { precision: 6, scale: 2, mode: 'number' }).notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

// Reports table
export const reports = pgTable('reports', {
  id: uuid('id').primaryKey().defaultRandom(),
  teammateId: uuid('teammate_id')
    .notNull()
    .references(() => teammates.id),
  month: text('month').notNull(), // YYYY-MM format
  totalHours: numeric('total_hours', { precision: 6, scale: 2, mode: 'number' }).notNull(),
  status: reportStatusEnum('status').notNull().default('To Do'),
  teammateName: text('teammate_name').notNull(), // Snapshot
  teamName: text('team_name').notNull(), // Snapshot
  metadata: jsonb('metadata'), // For future approval state, audit notes (v2+)
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

// Report Categories table
export const reportCategories = pgTable('report_categories', {
  id: uuid('id').primaryKey().defaultRandom(),
  reportId: uuid('report_id')
    .notNull()
    .references(() => reports.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  hours: numeric('hours', { precision: 6, scale: 2, mode: 'number' }).notNull(),
  isActive: boolean('is_active').notNull().default(true),
  source: reportCategorySourceEnum('source').notNull(),
  teamCategoryId: uuid('team_category_id').references(() => teamCategories.id), // Nullable, for team_default categories
  jiraIssueKey: text('jira_issue_key'), // e.g. "TIM-3", null for non-Jira rows
  jiraIssueSummary: text('jira_issue_summary'), // e.g. "Planning"
  jiraIssueUrl: text('jira_issue_url'), // e.g. "https://invirial.atlassian.net/browse/TIM-3"
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

// Relations
export const teamsRelations = relations(teams, ({ many }) => ({
  categories: many(teamCategories),
  teammates: many(teammates),
}));

export const teamCategoriesRelations = relations(teamCategories, ({ one, many }) => ({
  team: one(teams, {
    fields: [teamCategories.teamId],
    references: [teams.id],
  }),
}));

export const teammatesRelations = relations(teammates, ({ one, many }) => ({
  team: one(teams, {
    fields: [teammates.teamId],
    references: [teams.id],
  }),
  monthlyHours: many(teammateMonthlyHours),
  reports: many(reports),
}));

export const reportsRelations = relations(reports, ({ one, many }) => ({
  teammate: one(teammates, {
    fields: [reports.teammateId],
    references: [teammates.id],
  }),
  categories: many(reportCategories),
}));

export const reportCategoriesRelations = relations(reportCategories, ({ one }) => ({
  report: one(reports, {
    fields: [reportCategories.reportId],
    references: [reports.id],
  }),
  teamCategory: one(teamCategories, {
    fields: [reportCategories.teamCategoryId],
    references: [teamCategories.id],
  }),
}));
