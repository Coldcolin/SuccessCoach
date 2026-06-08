# Personal deployment

How to run Daily Success Coach for **your own use** — not a multi-tenant production SaaS. You need three pieces:

1. **PostgreSQL** (managed is fine; Supabase works well with this repo)
2. **API server** (Node / Express, long-lived process)
3. **Mobile client** (Expo Go + dev URL, a installable build, or a static Expo update server)

Pick the mobile option that matches how you want to use the app day to day.

---

## Shared prerequisites

### Secrets and config

Keep secrets in environment variables or a secrets manager — **never commit** `.env` (it is gitignored).

Production-oriented `.env` at the **repository root**:

```bash
NODE_ENV=production
PORT=8080

DATABASE_URL=postgresql://...
# Remote Postgres (e.g. Supabase): SSL is enabled automatically unless host is localhost
# DATABASE_SSL=false   # only if you intentionally disable SSL

JWT_ACCESS_SECRET=<64+ random chars>
JWT_REFRESH_SECRET=<64+ random chars>

AI_INTEGRATIONS_OPENROUTER_BASE_URL=https://openrouter.ai/api/v1
AI_INTEGRATIONS_OPENROUTER_API_KEY=<your key>
```

Generate JWT secrets once and store them safely:

```bash
openssl rand -hex 64
```

### Database

Apply schema before first API start:

```bash
pnpm --filter @workspace/db run push
```

For a personal project, `drizzle-kit push` is usually enough. Take backups if you already have data.

### Build the API

```bash
pnpm --filter @workspace/api-server run build
```

Run in production:

```bash
pnpm --filter @workspace/api-server run start
```

`start` loads `../../.env` and `../../.env.local` automatically. You can also inject env vars via your process manager or hosting dashboard.

Verify:

```bash
curl https://your-api-host/api/healthz
```

---

## Option A — Simplest personal stack (recommended)

**Supabase + API on a small host + Expo Go on your phone**

Good when only you (and maybe family) use the app and you are fine opening it in **Expo Go**.

### 1. Database — Supabase

- Create a project and copy the **connection string** (Session pooler or direct).
- Set `DATABASE_URL` in your API environment.
- Run `pnpm --filter @workspace/db run push` from your laptop against that URL.

Restrict the Supabase project: strong DB password, minimal dashboard access, optional IP restrictions.

### 2. API — small VPS or PaaS

Examples: a $5 VPS (Hetzner, DigitalOcean), [Fly.io](https://fly.io), [Railway](https://railway.app), or a home machine.

On the server:

1. Install Node 24 and pnpm.
2. Clone the repo (or deploy a built `dist` artifact).
3. Set env vars (no `.env` in git — use host secrets).
4. `pnpm install` → `pnpm --filter @workspace/api-server run build`
5. Keep the process alive with **systemd**, **pm2**, or the platform’s native restart policy.

Bind to the port your platform expects (`PORT` is required).

### 3. HTTPS in front of the API

Mobile apps and secure cookies work better with HTTPS.

- **Easiest**: [Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/connections/connect-apps/) or [Tailscale Funnel](https://tailscale.com/kb/1223/tailscale-funnel) → `https://api.yourname.example` → `localhost:8080`
- **Classic**: Caddy or nginx on the VPS with Let’s Encrypt

Point DNS (or tunnel hostname) at your API. No need to expose Postgres publicly.

### 4. Phone — Expo Go pointing at your API

Build is not required for personal use if you use Expo Go:

1. Install Expo Go on your phone.
2. On your laptop, run the dev workflow **or** publish with `EXPO_PUBLIC_API_URL` baked in (see Option B build).
3. Set:
   ```bash
   EXPO_PUBLIC_API_URL=https://api.yourname.example
   ```
   (must match your public API URL, no trailing slash)

For day-to-day use without a laptop running Metro, use **Option B** or **Option C** below.

---

## Option B — Installable app (personal device only)

**EAS Build + your hosted API**

Best when you want an icon on your home screen and no Expo Go.

1. Deploy the API (Option A, steps 1–3).
2. Install [EAS CLI](https://docs.expo.dev/build/setup/) and configure `eas.json` in `artifacts/daily-coach` if not present.
3. Set production env for the build:
   ```bash
   EXPO_PUBLIC_API_URL=https://api.yourname.example
   ```
4. Build for your Apple ID / Google account (internal/ad hoc distribution is enough for personal use):
   ```bash
   cd artifacts/daily-coach
   eas build --profile development   # or a production profile you define
   ```
5. Install the artifact on your device (TestFlight, ad hoc IPA, or internal Android track).

You alone maintain signing credentials; no App Store listing required for personal use.

---

## Option C — Static Expo update server (self-hosted web + Expo Go)

The repo can produce a **static Expo Go deployment** (bundles + manifests + landing page) and serve it with plain Node.

### Build static assets

Requires a public HTTPS hostname for the app shell (same idea as Replit deployment):

```bash
export EXPO_PUBLIC_DOMAIN=app.yourname.example
# If your API is on a different host:
export EXPO_PUBLIC_API_URL=https://api.yourname.example

pnpm --filter @workspace/daily-coach run build
```

`build.js` writes output under `artifacts/daily-coach/static-build/`.

### Serve

```bash
export PORT=3000
# optional: export BASE_PATH=/coach
pnpm --filter @workspace/daily-coach run serve
```

Put **HTTPS** in front (Caddy / Cloudflare). Open the landing page on a phone with **Expo Go** installed; scan or open the project from the page.

The static bundles still call your API at `EXPO_PUBLIC_API_URL` from build time — rebuild when the API URL changes.

---

## Option D — Replit autoscale (if you use Replit)

The repo includes `.replit` deployment metadata (`deploymentTarget = "autoscale"`). If this project lives on Replit:

- Database and secrets are typically injected there.
- API listens on `PORT` (8080 in port config).
- Expo workflow uses Replit-specific domains (`REPLIT_DEV_DOMAIN`, etc.).

This is convenient for personal hosting without managing a VPS, but ties you to Replit’s pricing and runtime.

---

## Security checklist (personal, not enterprise)

- Rotate `JWT_*` and OpenRouter keys if they were ever committed or shared.
- Use Supabase **pooler** + strong password; disable public access where possible.
- Do not expose Postgres port `5432` to the open internet.
- Keep `NODE_ENV=production` on the API; rely on rate limits already in Express (`/api` global + AI routes).
- OpenRouter: set usage limits in the OpenRouter dashboard.
- Back up Postgres occasionally (Supabase backups or `pg_dump`).

---

## Minimal production layout

```text
                    ┌─────────────────┐
                    │  Supabase PG    │
                    └────────▲────────┘
                             │ DATABASE_URL
┌──────────┐   HTTPS   ┌─────┴─────┐
│ Expo Go  │ ────────► │ API :8080 │  (VPS / Fly / tunnel)
│ or EAS   │   /api    └───────────┘
│   app    │
└──────────┘
     │
     └── EXPO_PUBLIC_API_URL → https://api.yourname.example
```

---

## Quick reference commands

| Task | Command |
|------|---------|
| Push DB schema | `pnpm --filter @workspace/db run push` |
| Build API | `pnpm --filter @workspace/api-server run build` |
| Run API | `pnpm --filter @workspace/api-server run start` |
| Build static Expo deploy | `EXPO_PUBLIC_DOMAIN=... pnpm --filter @workspace/daily-coach run build` |
| Serve static Expo deploy | `pnpm --filter @workspace/daily-coach run serve` |

For local development, see [development.md](./development.md).
