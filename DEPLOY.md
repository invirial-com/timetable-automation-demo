# Deploying TimeTable (Hetzner self-hosted)

Production runs on a Hetzner box (Ubuntu). Stack:

- **Postgres + Next.js app** in Docker Compose (`docker-compose.prod.yml`)
- **Host Nginx** reverse-proxying `timetable.invirial.com` → the app on `127.0.0.1:3000`, TLS via certbot
- App and DB bind to **loopback only** — host Nginx is the sole public entrypoint
- Migrations run as a **separate one-off** container so a bad migration can't crash-loop the app
- Deploys are **git pull + build on the box**

There are two distinct workflows below:

- **[Part 1 — Provisioning](#part-1--provisioning-one-off)** — run **once** when first standing up the box.
- **[Part 2 — Deploying](#part-2--deploying-every-release)** — the **one recurring command** you run on every release.

---

## Part 1 — Provisioning (one-off)

Everything here is done **once** per machine. After it's complete, day-to-day work is only Part 2.

### 1. Base setup & hardening (as root)

```bash
adduser deploy && usermod -aG sudo deploy          # then add SSH keys, disable root password login
ufw allow OpenSSH && ufw allow 80 && ufw allow 443 && ufw enable
curl -fsSL https://get.docker.com | sh && usermod -aG docker deploy

# Swap — the Next build is memory-tight on cx23 when Postgres is also running
fallocate -l 3G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab
```

(Nginx + certbot are installed in [step 5](#5-install-nginx--certbot).)

### 2. DNS

Point the `timetable.invirial.com` A record → the box's public IP. Confirm before running certbot:

```bash
dig +short timetable.invirial.com
```

### 3. Code + environment

**3a. Repo access (private repo — deploy key).** The repo is private and `scripts/deploy.sh` runs `git pull` unattended, so the box needs read-only, non-interactive access. Use a GitHub **deploy key** (SSH, scoped to this one repo, no expiry).

As the `deploy` user on the box:

```bash
ssh-keygen -t ed25519 -C "timetable-hetzner-deploy" -f ~/.ssh/id_ed25519_timetable -N ""
cat ~/.ssh/id_ed25519_timetable.pub    # copy this
```

Add the printed **public** key to the repo → **Settings → Deploy keys → Add deploy key** (leave "Allow write access" **unchecked**). Then tell SSH to use this key for GitHub:

```bash
cat >> ~/.ssh/config <<'EOF'
Host github.com
  IdentityFile ~/.ssh/id_ed25519_timetable
  IdentitiesOnly yes
EOF
chmod 600 ~/.ssh/config
ssh -T git@github.com    # expect: "Hi <org>/<repo>! You've successfully authenticated..."
```

**3b. Clone + env.** Prod deploys from the **`prod`** branch (not `main`). Use the **SSH** clone URL (not HTTPS) so the deploy key is used, and check out `prod`:

```bash
git clone -b prod git@github.com:<org>/<repo>.git /opt/timetable
# If /opt needs root to write: sudo git clone ... then sudo chown -R deploy:deploy /opt/timetable
cd /opt/timetable
cp .env.production.example .env.production
```

Edit `.env.production` (never committed — `.env*` is gitignored):

- `POSTGRES_PASSWORD` — a strong password; **use the same value** inside `DATABASE_URL`
- `NEXTAUTH_SECRET` — `openssl rand -base64 32`
- `NEXTAUTH_URL=https://timetable.invirial.com`
- Real `JIRA_*`, `SMTP_*`, and the LLM API key matching `LLM_PROVIDER`
- Leave `MOCK_INTEGRATIONS=false` and `DATABASE_URL` pointing at the `db` service host (`@db:5432`, no `sslmode`)

### 4. Migrate data Neon → local Postgres

**One-off** — this is the actual move off Neon. Skip this entire step if the current Neon data is disposable (Part 2's first run will create a fresh schema; then bootstrap a user — see [First login user](#first-login-user)).

```bash
# Bring up just the database
docker compose --env-file .env.production -f docker-compose.prod.yml up -d db

# Dump Neon (direct, non-pooled URL)
pg_dump "postgresql://neondb_owner:<...>@<host>.neon.tech/neondb?sslmode=require" -Fc -f neon.dump

# Restore into the local container DB (127.0.0.1:5432 is published for the host)
pg_restore --no-owner --no-privileges \
  -d "postgresql://timetable:<POSTGRES_PASSWORD>@127.0.0.1:5432/timetable" neon.dump
```

> Do not commit `neon.dump`. If you dump inside the repo, delete it afterward (or add `*.dump` to `.gitignore`).

### 5. Install Nginx + certbot

Nginx runs on the **host** (not containerized) — this is the cleanest way to route multiple subdomains to different apps later. Ubuntu's packaged Nginx is fine for a reverse proxy; no build or version pinning needed.

```bash
sudo apt update && sudo apt install -y nginx certbot python3-certbot-nginx
```

This installs three things:

- **nginx** — the reverse proxy (starts automatically as a systemd service)
- **certbot** — the Let's Encrypt client
- **python3-certbot-nginx** — the plugin that lets `certbot --nginx` auto-edit the config for TLS

Verify and tidy up before adding the site config:

```bash
systemctl status nginx --no-pager        # should be active (running)
curl -I localhost                         # default nginx welcome page over :80
sudo rm -f /etc/nginx/sites-enabled/default   # drop the default site so it can't shadow ours
sudo ufw status                           # confirm 80/tcp and 443/tcp are ALLOW (from step 1)
```

> certbot (step 7) validates over **port 80**, so the firewall must allow it before you request a cert. If `ufw` doesn't list 80/443, add them: `sudo ufw allow 80 && sudo ufw allow 443`.

### 6. Nginx reverse proxy

Create `/etc/nginx/sites-available/timetable.invirial.com`:

```nginx
server {
    listen 80;
    server_name timetable.invirial.com;
    client_max_body_size 20m;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
    }
}
```

```bash
sudo ln -s /etc/nginx/sites-available/timetable.invirial.com /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```

**Adding a second system later:** create a **new** file in `sites-available` with its own `server_name` and `proxy_pass` port. This block never changes.

### 7. TLS

```bash
sudo certbot --nginx -d timetable.invirial.com
```

Rewrites the server block to 443 + HTTP→HTTPS redirect. Auto-renew runs via the certbot systemd timer — nothing to re-run. Verify once:

```bash
sudo certbot renew --dry-run
```

### 8. Nightly backups (one-off setup, then runs on its own)

Now that the DB is self-hosted, you own the backups. Add a cron entry (`crontab -e`):

```bash
0 2 * * * docker compose --env-file /opt/timetable/.env.production -f /opt/timetable/docker-compose.prod.yml \
  exec -T db pg_dump -U timetable timetable | gzip > /opt/backups/timetable-$(date +\%F).sql.gz \
  && find /opt/backups -name 'timetable-*.sql.gz' -mtime +14 -delete
```

(`mkdir -p /opt/backups` first.)

### First login user

If you started from a fresh DB (skipped step 4), bootstrap the first user after the first deploy:

```bash
docker compose --env-file .env.production -f docker-compose.prod.yml run --rm migrator \
  npx tsx scripts/create-user.ts you@invirial.com "Your Name" 'your-password'
```

Subsequent users are added via the in-app invitations flow.

---

## Part 2 — Deploying (every release)

Prod deploys from the **`prod`** branch, which is a deployment pointer — you develop on `main` and promote to `prod` to release. Two steps:

**1. Promote (from your machine):** fast-forward `main` into `prod` and push.

```bash
git push origin main:prod        # promote current main to prod
```

(Or, for a controlled release, merge/PR `main` → `prod` and push the branch.)

**2. Deploy (on the box):** the **only recurring command**.

```bash
cd /opt/timetable && ./scripts/deploy.sh
```

`scripts/deploy.sh` does: **sync to `origin/prod`** (`fetch` + `checkout prod` + `reset --hard` — the box exactly matches remote `prod`; local edits are discarded) → build the app image → ensure `db` is up → run pending migrations (`migrator` container, idempotent) → restart the app → health-check `http://127.0.0.1:3000/api/version`.

Flags / overrides:

- `./scripts/deploy.sh --no-pull` — deploy the current checkout without touching git.
- `DEPLOY_BRANCH=staging ./scripts/deploy.sh` — deploy a different branch (e.g. a staging box).

> The box is **hard-reset** to `origin/prod` on every deploy — never make local commits or edit files under `/opt/timetable` on the server; they'll be discarded. All environment differences live in `.env.production` (untracked), which is left alone.

### Verify a deploy

```bash
curl -sk https://timetable.invirial.com/api/version     # version JSON over TLS
```

Then browse `https://timetable.invirial.com/login`, sign in (confirms SMTP + `NEXTAUTH_URL`), and open a report → **Fetch Jira hours** → **Generate distribution** → **Download PDF** to confirm Jira, the LLM key, and export all work from the box.

### Useful operations

```bash
# Logs
docker compose --env-file .env.production -f docker-compose.prod.yml logs -f app

# Run migrations manually (deploy.sh already does this)
docker compose --env-file .env.production -f docker-compose.prod.yml run --rm migrator

# Restart just the app
docker compose --env-file .env.production -f docker-compose.prod.yml restart app
```
