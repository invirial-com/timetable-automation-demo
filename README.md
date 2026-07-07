# TimeTable

Internal web app for automated monthly timesheet reporting. Managers pull Jira project hours, use an LLM to distribute remaining hours across categories, review inline, and export as PDF.

## Quick Start

```bash
# Start Postgres
docker compose up -d

# Install dependencies
npm install

# Apply migrations & seed (teams, teammates, sample reports)
set -a && source .env.local && set +a
npx drizzle-kit migrate
npx tsx scripts/seed.ts

# Create your first login user (email must be @invirial.com)
npx tsx scripts/create-user.ts you@invirial.com "Your Name" 'your-password'
# Or run with no args for an interactive prompt:
#   npx tsx scripts/create-user.ts

# Run dev server
npm run dev
# → http://localhost:3000
```

Sign in at `/login` with the email/password you just created. After the initial user is in, additional users are added through the in-app **invitations** flow (no further CLI needed).

## Stack

| Layer | Technology |
| --- | --- |
| Framework | Next.js 16 (App Router) + TypeScript |
| Styling | Tailwind CSS v4 |
| Database | Postgres via Docker (local & self-hosted in prod on Hetzner) |
| ORM | Drizzle ORM |
| Auth | NextAuth v4 — email/password OTP + invitations (Google SSO descoped from v1) |
| LLM | Anthropic / OpenAI / Gemini (switch via `LLM_PROVIDER` env var) |
| PDF | @react-pdf/renderer (server-side) |

## Progress

- ✅ Phase 0 — Bootstrap: DB schema, LLM multi-provider layer, integration stubs
- ✅ Phase 1 — Auth + Shell: login page, session guard, sidebar nav
- ✅ Phase 2 — Teams CRUD: teams, categories, teammates management
- ✅ Phase 3 — Dashboard: teammate list, month picker, team filter, status badges
- ✅ Phase 4 — Report Screen: start report, inline editing, active/inactive toggle, custom categories, auto-Done on save
- ✅ Phases A–F (v1 re-plan) — decimal hours, previous-report inheritance, Jira fetch, LLM distribute, inline rebalance/validation, PDF export
- ✅ Auth — email/password OTP + invitation flow
- ✅ Jira — real Atlassian Cloud client wired to "Fetch Jira hours"
- 🚫 Descoped from v1: Google SSO, Google Sheets/Drive export

**Status:** ready for v1 production deployment (pending env-var provisioning).

## Key Environment Variables

```env
DATABASE_URL=postgres://...
NEXTAUTH_SECRET=...
NEXTAUTH_URL=http://localhost:3000
LLM_PROVIDER=anthropic          # anthropic | openai | gemini
ANTHROPIC_API_KEY=...
JIRA_BASE_URL=https://your-org.atlassian.net
JIRA_SERVICE_EMAIL=...
JIRA_API_TOKEN=...
MOCK_INTEGRATIONS=false         # Jira is real-only; other integrations honor this flag
```

See `.env.local.example` for the full list.

## Deployment

Production is self-hosted on Hetzner (Docker Compose + host Nginx). See **`DEPLOY.md`** — split into one-off provisioning and the per-release deploy command (`./scripts/deploy.sh`).

## Docs

See `CLAUDE.md` for the full project guide: architecture decisions, conventions, development workflow, and phase-by-phase implementation notes.
