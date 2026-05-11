ALTER TABLE "monthly_defaults" ALTER COLUMN "default_hours" SET DATA TYPE numeric(6, 1);--> statement-breakpoint
ALTER TABLE "report_categories" ALTER COLUMN "hours" SET DATA TYPE numeric(6, 1);--> statement-breakpoint
ALTER TABLE "reports" ALTER COLUMN "total_hours" SET DATA TYPE numeric(6, 1);--> statement-breakpoint
ALTER TABLE "teammate_monthly_hours" ALTER COLUMN "hours" SET DATA TYPE numeric(6, 1);