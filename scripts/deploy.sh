#!/usr/bin/env bash
# Deploy / update TimeTable on the Hetzner box.
#   ./scripts/deploy.sh            # sync to origin/prod, build, migrate, restart
#   ./scripts/deploy.sh --no-pull  # skip the git sync (deploy current checkout)
#
# Prod deploys from the `prod` branch (override with DEPLOY_BRANCH=...). The box is
# hard-reset to origin/<branch>, so never make local commits/edits here — they'll be
# discarded. Promote releases with:  git push origin main:prod  (from your machine).
#
# Run from the repo root on the server. Requires .env.production to exist.
set -euo pipefail

cd "$(dirname "$0")/.."

BRANCH="${DEPLOY_BRANCH:-prod}"
COMPOSE="docker compose --env-file .env.production -f docker-compose.prod.yml"

if [[ ! -f .env.production ]]; then
  echo "✗ .env.production not found. Copy .env.production.example and fill it in." >&2
  exit 1
fi

if [[ "${1:-}" != "--no-pull" ]]; then
  echo "→ syncing to origin/$BRANCH (hard reset — local changes discarded)"
  git fetch origin "$BRANCH"
  git checkout "$BRANCH"
  git reset --hard "origin/$BRANCH"
fi

echo "→ building app + migrator images"
# Build both: the migrator is under the `tools` profile, so it isn't rebuilt
# implicitly. Without this, `run --rm migrator` uses a stale image and silently
# skips new migration files.
$COMPOSE build app
$COMPOSE build migrator

echo "→ ensuring db is up"
$COMPOSE up -d db

echo "→ running migrations"
$COMPOSE run --rm migrator

echo "→ starting app"
$COMPOSE up -d app

echo "→ waiting for health"
sleep 3
if curl -fsS http://127.0.0.1:3000/api/version; then
  echo
  echo "✓ deployed"
else
  echo "✗ app did not respond on :3000 — check: $COMPOSE logs app" >&2
  exit 1
fi
