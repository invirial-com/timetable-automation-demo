# TimeTable

Internal web app for automated monthly timesheet reporting. Managers pull Jira project hours, use an LLM to distribute remaining hours across categories, review inline, and export as PDF or Google Sheets.

## Quick Start

```bash
# Start Postgres
docker compose up -d

# Install dependencies
npm install

# Apply migrations & seed
set -a && source .env.local && set +a
npx drizzle-kit migrate
npx tsx scripts/seed.ts

# Run dev server
npm run dev
# → http://localhost:3000
```

Sign in as one of the seeded managers (Alice, Bob, or Carol) — no password required in local mode.

## Stack

| Layer | Technology |
| --- | --- |
| Framework | Next.js 16 (App Router) + TypeScript |
| Styling | Tailwind CSS v4 |
| Database | Postgres via Docker (local) / Vercel Postgres (prod) |
| ORM | Drizzle ORM |
| Auth | NextAuth v4 — mock credentials locally, Google SSO in prod |
| LLM | Anthropic / OpenAI / Gemini (switch via `LLM_PROVIDER` env var) |
| PDF | @react-pdf/renderer (server-side) |

## Progress

- ✅ Phase 0 — Bootstrap: DB schema, LLM multi-provider layer, integration stubs
- ✅ Phase 1 — Auth + Shell: login page, session guard, sidebar nav
- ✅ Phase 2 — Teams CRUD: teams, categories, teammates management
- ✅ Phase 3 — Dashboard: teammate list, month picker, team filter, status badges
- ✅ Phase 4 — Report Screen: start report, inline editing, active/inactive toggle, custom categories, auto-Done on save
- 🔜 Phase 5 — Integrations: Jira fetch button, LLM distribution, re-run with overwrite confirmation
- 🔜 Phase 5 — Integrations: real Jira fetch, LLM distribute endpoint
- 🔜 Phase 6 — Export: PDF download, Google Sheets stub

## Key Environment Variables

```env
DATABASE_URL=postgres://...
NEXTAUTH_SECRET=...
NEXTAUTH_URL=http://localhost:3000
LLM_PROVIDER=anthropic          # anthropic | openai | gemini
ANTHROPIC_API_KEY=...
MOCK_INTEGRATIONS=true          # true = mocks, false = real APIs
```

See `.env.local.example` for the full list.

## Docs

See `CLAUDE.md` for the full project guide: architecture decisions, conventions, development workflow, and phase-by-phase implementation notes.
