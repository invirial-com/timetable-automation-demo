# TimeTable — Project Guide for Claude Code

## Overview
TimeTable is an internal web app that automates monthly timesheet reporting. Managers select teammates, pull real project hours from Jira, use LLM to distribute remaining hours across categories, review, and export as PDF.

**Status**: Ready for v1 production deployment (pending env-var provisioning). Email/password + invitation auth is the launch auth model. Google SSO and Google Sheets/Drive export were descoped from v1 (2026-05-14) — see the "v1 descoped" section below.

> Re-plan v1 in progress (see `.claude/plans/we-have-specs-in-iridescent-harp.md`). Phases A–G replace the original Phase 5/6 plan to fully implement spec section 3 (Jira fetch + LLM distribute + auto-rebalance), section 6 (LLM details), section 7 (export), and section 8 (production auth/integrations).
>
> **Next.js 16 note**: Route protection uses `proxy.ts` (not `middleware.ts` — that convention was deprecated in Next.js 16).

---

## Quick Start

### Prerequisites
- Docker & Docker Compose
- Node.js 18+ (tested with v24)
- Postgres running locally (via Docker)

### Setup
```bash
# Start Postgres
docker compose up -d

# Install dependencies (if not done)
npm install

# Load env vars and run migrations
set -a && source .env.local && set +a
npx drizzle-kit migrate

# Seed sample data (teams, teammates, sample reports — NOT login users)
npx tsx scripts/seed.ts

# Create your first login user (email must be @invirial.com)
npx tsx scripts/create-user.ts you@invirial.com "Your Name" 'your-password'
# Or run with no args for an interactive prompt.
# Further users are added via the in-app invitations flow.

# Start dev server
npm run dev
# Open http://localhost:3000
```

### Current State

- ✅ Phase 0: DB schema, LLM layer (Anthropic/OpenAI/Gemini), integration stubs (Jira/Sheets/Auth)
- ✅ Phase 1: Login page, session-based auth guard, sidebar nav shell
- ✅ Phase 2: Teams + categories CRUD, teammates CRUD (add/edit/deactivate/delete)
- ✅ Phase 3: Dashboard — teammate list, month picker, team filter, report status badges
- ✅ Phase 4: Report screen — start report, inline hour editing, active/inactive toggle, custom categories, save → auto-Done

**Re-plan (v1 spec alignment):**

- ✅ Phase A: Decimal-hours migration — `report_categories.hours`, `reports.total_hours`, `monthly_defaults.default_hours`, `teammate_monthly_hours.hours` migrated to `numeric(6,1)` with Drizzle `mode: 'number'`. UI inputs accept `step=0.1`.
- ✅ Phase B: Previous-report inheritance — `createReport` now finds the teammate's most recent prior report (by YYYY-MM lexical order), copies non-Jira rows (preserving `isActive` and `source`, resetting `hours` to 0), drops `jira_project` rows, then adds team-default categories created since the prior report. First reports still seed from current team-defaults. Whole thing runs in a single `db.transaction`.
- ✅ Phase C: Jira fetch flow — `POST /api/reports/[reportId]/jira` loads the report's teammate, calls `jiraClient.getWorklogs(email, month)` (mock or real per `MOCK_INTEGRATIONS`), rounds hours to one decimal, drops zero-hour projects, and atomically replaces all `source='jira_project'` rows for the report. Response: `{ jiraHours, gap, projects, overTotal }`. Editor has a "Fetch Jira hours" button + banner area that shows info/warn/error states (zero hours, over-total warning, project pull summary).
- ✅ Phase D: LLM distribute flow — `POST /api/reports/[reportId]/distribute` loads the report, computes `gapHours = totalHours − sum(jira active)`, rejects when gap < 0 or no active non-Jira categories, calls `distribute()` (provider per `LLM_PROVIDER`), maps results back to category IDs by name (case-insensitive), zeros any dropped categories, writes inside a transaction. Anthropic provider upgraded to `submit_distribution` tool-use; Gemini upgraded to `responseSchema` — both deliver guaranteed structured output, replacing regex extraction. Default Gemini model is `gemini-2.5-flash`. Editor auto-triggers distribute after a non-zero Jira fetch; shows "Generate distribution" when nothing has been distributed yet; shows "Re-run distribution" (with confirm dialog) once non-Jira hours exist. Verified end-to-end against Gemini: sum equals gap, all one-decimal.
- ✅ Phase E: Inline editing + validation — editor has a `rebalance()` helper that proportionally adjusts other active non-Jira rows on every edit so `sum(active) = totalHours` (equal split when others are all zero, rounding drift absorbed by largest entry). Jira rows are never touched by rebalance; a per-row **Override** toggle (session-only, not persisted) flips Jira values into editable inputs that themselves trigger non-Jira rebalance. Persistent amber banner shows when `sum(active Jira) > totalHours`. Save is disabled until `|activeSum − totalHours| ≤ 0.05` and Jira is not over-total. `PATCH /api/reports/[reportId]` no longer trusts a client-supplied status — it reads the latest category sums in a transaction and recomputes Done/To Do server-side. Client save is now sequential (PUT categories → PATCH report) so the recompute sees the latest state.
- ✅ Phase F: Export — `GET /api/reports/[reportId]/export/pdf` renders an A4 PDF with `@react-pdf/renderer` (`lib/export/pdf.tsx`), showing teammate/team/month header, monthly hours + status badge, and a sorted (Jira → team default → custom) one-decimal hours table with total row and generated-at footer; returns `application/pdf` with a slugged filename. Report editor shows an Export section gated by `status === 'Done' && !dirty && !saving` with a Download PDF link and a disabled-reason tooltip when not exportable. (A `POST /api/reports/[reportId]/export/sheets` route and `sheetsClient` stub remain in the codebase but the UI button has been removed — Sheets export is descoped from v1.)
- ✅ Phase G (descoped scope): Real Jira Cloud client is live (`lib/integrations/jira/client.ts`); auth is real (email/password OTP + invitations, see `lib/auth.ts`). Google SSO and Sheets/Drive integrations are explicitly **out of scope for v1**.

### v1 descoped (do not propose adding back without confirming)

Decided 2026-05-14, after the email/password + invitation auth flow and PDF export were judged sufficient for the internal audience:

- **Google SSO** — not needed for v1. `lib/auth.ts` uses an OTP credentials provider backed by user invitations. Do not propose adding NextAuth Google provider or `GOOGLE_CLIENT_ID/SECRET`/`GOOGLE_WORKSPACE_DOMAIN` env vars.
- **Google Sheets / Drive export** — UI button removed from the report editor. The `/api/reports/[reportId]/export/sheets` route and `sheetsClient` are dead code kept in place in case a future version re-enables them; do not wire a real Drive client without product confirmation.
- **Teamate→Teammate typo cleanup** — cosmetic, deferred.

---

## Stack

| Layer | Technology |
|-------|-----------|
| Framework | Next.js 16 (App Router) + TypeScript |
| Styling | Tailwind CSS v4 |
| Forms | React Hook Form + Zod |
| Database | Postgres (Docker — locally and self-hosted in prod on Hetzner) |
| ORM | Drizzle ORM |
| Auth | NextAuth v4 (credentials in local, Google SSO in prod) |
| LLM | Multi-provider: Anthropic / OpenAI / Gemini |
| PDF | @react-pdf/renderer (server-side) |

---

## Project Structure

```
app/                          # Next.js App Router pages
├── (public)/                 # Unauthenticated routes (route group — parens stripped from URL)
│   └── login/page.tsx        # Email/password login (OTP-based)
├── (protected)/              # Authenticated routes (guarded by proxy.ts)
│   ├── layout.tsx            # Auth guard + sidebar nav
│   ├── dashboard/page.tsx    # Teammate list + month picker (Phase 3)
│   ├── teams/
│   │   ├── page.tsx          # Teams list — create/edit/delete
│   │   └── [teamId]/page.tsx # Team detail — categories + teammates CRUD
│   └── reports/[id]/page.tsx # Report screen (Phase 4)
└── api/                      # REST API routes
    ├── auth/[...nextauth]/   # NextAuth handler
    ├── teams/                # Teams + categories CRUD
    ├── teammates/            # Teammate updates
    ├── reports/              # Report generation + export (Phase 4+)
    └── version/              # Public app version endpoint (no auth)

lib/
├── db/
│   ├── schema.ts             # Drizzle schema (single source of truth)
│   ├── index.ts              # DB client
│   └── queries/              # Query functions per entity (no raw SQL in routes)
│       ├── teams.ts
│       ├── categories.ts
│       └── teammates.ts
├── integrations/
│   ├── jira/                 # Mock + real clients
│   ├── sheets/
│   └── auth/
├── ai/                       # LLM distribution layer
│   ├── types.ts
│   ├── providers/            # Anthropic, OpenAI, Gemini
│   ├── prompts.ts
│   ├── distribute.ts
│   └── index.ts
└── export/pdf.tsx            # PDF renderer component (Phase 6)

components/
├── ui/                       # Reusable: Modal, ConfirmDialog
├── teams/                    # TeamList, CategorySection, TeammateSection, modals
└── auth/                     # LoginForm

proxy.ts                      # Route protection (Next.js 16: was middleware.ts)
```

---

## Version Endpoint

`GET /api/version` — public, unauthenticated (not in the `proxy.ts` matcher). Returns the app's semantic version:

```json
{ "version": "1.0.0" }
```

The version string lives as the exported `APP_VERSION` constant in `app/api/version/route.ts`. Bump it there on release.

---

## Environment Variables

### Required

```
DATABASE_URL                  # Postgres connection
NEXTAUTH_SECRET               # NextAuth session/JWT key + login-ticket HMAC
NEXTAUTH_URL                  # Auth callback URL
LLM_PROVIDER                  # anthropic | openai | gemini
ANTHROPIC_API_KEY             # Required if LLM_PROVIDER=anthropic
OPENAI_API_KEY                # Required if LLM_PROVIDER=openai
GEMINI_API_KEY                # Required if LLM_PROVIDER=gemini
JIRA_BASE_URL                 # Jira is real-only — always required
JIRA_SERVICE_EMAIL
JIRA_API_TOKEN
SMTP_HOST                     # Login OTP + invitation delivery (defaults to smtp.gmail.com)
SMTP_PORT                     # Defaults to 465
SMTP_SECURE                   # Defaults to "true"
SMTP_USER
SMTP_APP_PASSWORD             # Or SMTP_PASSWORD as an alias
EMAIL_FROM                    # Falls back to SMTP_USER if unset
MOCK_INTEGRATIONS             # false in prod (Jira ignores this flag)
```

**See `.env.local.example` for the full list with sample values.**

---

## Database Schema

**Tables** (all columns with timestamps):
- `teams` — name, deletedAt
- `team_categories` — teamId, name, deletedAt
- `teammates` — firstName, lastName, email, teamId, isActive, roles (JSONB), deletedAt
- `monthly_defaults` — month (YYYY-MM), defaultHours
- `teammate_monthly_hours` — teammateId, month, hours
- `reports` — teammateId, month, totalHours, status, snapshots (teammateName, teamName), metadata (JSONB)
- `report_categories` — reportId, name, hours, isActive, source (enum), teamCategoryId

**Extensibility**: `reports.metadata` and `teammates.roles` JSONB columns reserved for v2+ features (approvals, audit, multi-role) without schema changes.

Run `npx drizzle-kit studio` to browse the schema visually.

---

## Integration Switching

All integrations (Jira, Sheets, Auth) are abstracted behind `lib/integrations/`. Use `MOCK_INTEGRATIONS=true` to toggle:

```env
MOCK_INTEGRATIONS=true       # Use all mocks (development)
MOCK_INTEGRATIONS=false      # Use real APIs (production)
```

Each mock-capable integration (e.g., `lib/integrations/sheets/index.ts`) exports the active client:
```ts
export const sheetsClient = process.env.MOCK_INTEGRATIONS === 'true'
  ? mockSheetsClient
  : realSheetsClient;
```

Swapping to real APIs: Implement `client.ts` and update the selector in `index.ts`. No routing changes needed.

**Jira is real-only** — the mock was removed once `realJiraClient` was implemented and verified against `invirial.atlassian.net`. `MOCK_INTEGRATIONS` no longer affects Jira.

---

## LLM Provider Switching

Switch LLM providers with a single env var:
```env
LLM_PROVIDER=anthropic        # Default
LLM_PROVIDER=openai           # ChatGPT
LLM_PROVIDER=gemini           # Google Gemini
```

All providers use the **same prompt** and **same output schema**. Implementation is in `lib/ai/providers/`. Each provider handles its SDK-specific details (tool use vs. JSON mode, etc.).

**How it works**: `lib/ai/index.ts` imports the active provider and exports a `distribute()` function. The caller doesn't care which provider is behind the scenes.

---

## Authentication Flow

1. User lands on `/login` (unprotected route)
2. Submits email + password — server verifies and issues a short-lived OTP via email
3. User enters the OTP code → session created (NextAuth JWT strategy)
4. Redirected to `/dashboard` (protected)
5. `proxy.ts` guards `/dashboard`, `/teams`, `/reports` routes
6. The first user is bootstrapped via `scripts/create-user.ts`; subsequent users are added through the in-app invitation flow
7. Email domain is restricted to `@invirial.com` (see `lib/auth/email.ts`)
8. Disabled users are kicked out on next request (the JWT callback re-checks `users.disabledAt`)

Google SSO is **descoped from v1** — see the "v1 descoped" section above. Do not propose swapping in a Google provider without product confirmation.

---

## Code Conventions

### Database Access
- Query functions live in `lib/db/queries/*.ts` (one per entity)
- Routes import query functions, never execute raw SQL
- Drizzle's type inference handles type safety

### API Routes
- Mutations (POST/PATCH) validate input with Zod
- Return JSON + HTTP status code
- Errors: return `{ error: string, code: string }`

### Components
- Client components: `'use client'` at top
- Server components: no directive (default)
- Form validation: React Hook Form + Zod

### Types
- Domain types (Team, Report, etc.) in `types/index.ts` derived from Drizzle schema
- Don't duplicate schema types in TypeScript

---

## Development Workflow

### Start Dev Server
```bash
npm run dev
```
Open http://localhost:3000/login

### Database Migrations

```bash
# Generate migration from schema changes
npx drizzle-kit generate

# Apply migrations locally (reads .env.local)
npm run db:migrate

# View schema in browser
npx drizzle-kit studio
```

**Production migrations (self-hosted on Hetzner — deploys do NOT run them automatically):**

Prod runs via Docker Compose on the Hetzner box (`docker-compose.prod.yml`), with a self-hosted Postgres `db` container and host Nginx terminating TLS. Migrations run as a one-off `migrator` container, kept out of app startup so a bad migration can't crash-loop the app.

1. Generate + commit migrations from the schema:

   ```bash
   npx drizzle-kit generate
   git add drizzle/ && git commit -m "..."
   ```

2. On the server, deploy (pulls, builds, migrates, restarts):

   ```bash
   cd /opt/timetable && ./scripts/deploy.sh
   ```

   `deploy.sh` runs `docker compose --env-file .env.production -f docker-compose.prod.yml run --rm migrator`, which invokes `npm run db:migrate` against the local `db` container. Only missing migrations are applied.

### Seed Data
```bash
set -a && source .env.local && set +a
npx tsx scripts/seed.ts
```

### Run Tests (coming Phase 2+)
```bash
npm test
```

---

## Production Deployment (Hetzner)

Prod is self-hosted on a Hetzner box (Ubuntu). Stack: **Postgres + Next.js app in Docker Compose**, **host Nginx** reverse-proxying `timetable.invirial.com` → the app on `127.0.0.1:3000`, TLS via certbot. App and DB bind to loopback only; migrations run as a separate one-off `migrator` container.

**Full runbook lives in `DEPLOY.md`** — split into one-off provisioning (box setup, DNS, Neon→local data migration, Nginx, TLS, backups) and the per-release deploy.

**Repo artifacts:**
- `Dockerfile` — multi-stage. `runner` = lean standalone app (`output: 'standalone'` in `next.config.ts`); `migrator` = full deps for `drizzle-kit`/`tsx` one-offs.
- `docker-compose.prod.yml` — `db` (postgres:17-alpine, `pgdata` volume, `127.0.0.1:5432`), `app` (`127.0.0.1:3000`), `migrator` (under the `tools` profile).
- `.env.production.example` — copy to `.env.production` **on the server** (gitignored). Feeds both compose interpolation (`POSTGRES_*`) and the app container, so always run compose with `--env-file .env.production`.
- `scripts/deploy.sh` — the per-release command: sync to `origin/prod` (hard reset) → build → migrate → restart → health-check `/api/version`.

**Prod deploys from the `prod` branch** (a deployment pointer; `main` is promoted to it). Release = promote, then deploy:
```bash
git push origin main:prod            # promote (from your machine)
cd /opt/timetable && ./scripts/deploy.sh   # deploy (on the box)
```
The box is hard-reset to `origin/prod` each deploy — don't edit files there; `.env.production` (untracked) is left alone.

---

## Out of Scope — v1

Don't implement these; they're explicitly v2+:
- Multiple teams per teammate
- Teammate self-access (managers only, always)
- Approval workflows (auto-Done after generation)
- Audit logs
- Bulk export (one teammate at a time)
- Aggregate analytics / reporting
- Mobile/tablet (desktop only)
- Multi-language (English only)
- Custom report templates (fixed PDF/Sheets layout)
- Per-category hour ranges in UI
- Notifications / Slack / email alerts
- Multi-timezone (Europe/Kyiv only)

---

## Key Files for Implementation

### Phase 1 (Auth + Shell) ✅

- `lib/auth.ts` — NextAuth config (email/password OTP credentials provider)
- `lib/auth/` — login tickets, OTP, email domain, password hashing
- `app/(public)/login/page.tsx` — email/password login form
- `app/(protected)/layout.tsx` — auth guard + nav shell
- `scripts/create-user.ts` — bootstrap the first login user
- `proxy.ts` — route protection (Next.js 16)

### Phase 2 (Teams CRUD) ✅

- `app/(protected)/teams/page.tsx` — team list (create/edit/delete)
- `app/(protected)/teams/[teamId]/page.tsx` — team detail: categories + teammates CRUD
- `lib/db/queries/teams.ts`, `categories.ts`, `teammates.ts` — query functions
- `components/teams/` — TeamList, CategorySection, TeammateSection, modals
- `components/ui/modal.tsx`, `confirm-dialog.tsx` — reusable UI

### Phase 3 (Dashboard) ✅

- `app/(protected)/dashboard/page.tsx` — reads `?month=YYYY-MM`, fetches teammate+report data
- `lib/db/queries/reports.ts` — `getDashboardRows(month)`, `getMonthlyHours(teammateId, month)`
- `components/dashboard/month-picker.tsx` — prev/next navigation via URL query param
- `components/dashboard/teammate-table.tsx` — team filter, status badges, View Report links
- `app/(protected)/reports/[teammateId]/[month]/page.tsx` — report page (Phase 4 complete)

### Phase 4 (Report Screen) ✅

- `app/(protected)/reports/[teammateId]/[month]/page.tsx` — fetches teammate + report, shows editor or start button
- `lib/db/queries/report-editor.ts` — `createReport`, `getReportWithCategories`, `updateReport`, `bulkUpdateCategories`, `addCustomCategory`, `deleteCustomCategory`
- `components/report/start-report-button.tsx` — creates report on first visit (idempotent POST)
- `components/report/report-editor.tsx` — inline hour inputs, active toggle, custom categories, save → auto-Done when sum matches total
- `app/api/reports/` — POST create, PATCH update, PUT bulk categories, POST/DELETE custom category

### Phase 5 (Integrations — next)

- `lib/integrations/jira/client.ts` — real Jira Cloud client; wired to "Fetch Jira" button on report screen
- `app/api/reports/[reportId]/jira/route.ts` — POST fetch Jira hours → write jira_project categories
- `app/api/reports/[reportId]/distribute/route.ts` — POST LLM distribute → fill non-Jira categories
- `components/report/jira-section.tsx` — Fetch Jira button + locked Jira category rows
- `components/report/distribute-section.tsx` — Distribute button + overwrite confirmation

### Phase 6 (Export)

- `lib/export/pdf.tsx` — PDF renderer
- `app/api/reports/[reportId]/export/pdf/route.ts` — PDF download
- `app/api/reports/[reportId]/export/sheets/route.ts` — Sheets stub

---

## Debugging

### Database
```bash
# View live schema & data
npx drizzle-kit studio

# Check Postgres logs
docker compose logs postgres
```

### NextAuth
- Session visible in browser DevTools → Application → Cookies (`next-auth`)
- Errors logged to terminal during `npm run dev`

### LLM Distribution
- Mock response in `lib/ai/distribute.ts` with `if (process.env.NODE_ENV === 'development')`
- Check `ANTHROPIC_API_KEY` env var is set
- API errors returned to client; check browser Network tab

---

## Common Tasks

### Add a New Team Category
1. UI: `app/(protected)/teams/[teamId]/page.tsx` — add form field
2. API: Create POST endpoint or use Server Action
3. Query: Add to `lib/db/queries/teams.ts`

### Change LLM Prompt
Edit `lib/ai/prompts.ts`. All providers use the same prompt.

### Add New Report Field
1. Update `lib/db/schema.ts`
2. Run `npx drizzle-kit generate && npx drizzle-kit migrate`
3. Update type in `types/index.ts` if needed

### Test Jira Fetch

Log time in Jira against a project visible to `JIRA_SERVICE_EMAIL`, then trigger "Fetch Jira hours" on the report screen. The real client lives in `lib/integrations/jira/client.ts`.

---

## Resources

- **Spec**: `/specs/timetable-spec-v1.docx` (original product spec)
- **Plan**: `.claude/plans/giggly-hatching-haven.md` (architecture & phases)
- **Schema Docs**: `npx drizzle-kit studio`
- **NextAuth Docs**: https://authjs.dev
- **Drizzle Docs**: https://orm.drizzle.team

---

## Known Limitations (v1)

- Auth is email/password OTP + invitations (no SSO); Google SSO is descoped from v1
- Jira integration uses the real Atlassian API; ensure `JIRA_*` env vars are set
- No rate limiting on API endpoints
- PDF export is synchronous (no queue)
- Google Sheets export is descoped from v1 — UI hidden; backend stub left in place
