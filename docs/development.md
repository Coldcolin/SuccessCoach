# Local development

How to run the Daily Success Coach API and Expo app on your machine. This is a **pnpm workspace** — install dependencies once at the repo root.

## Prerequisites

- **Node.js 24** (matches `.replit` / Replit stack)
- **pnpm** (npm and yarn are blocked by the root `preinstall` script)
- **PostgreSQL** reachable from your machine (e.g. [Supabase](https://supabase.com) — the project uses Drizzle + `pg`)
- **OpenRouter API key** for AI coaching endpoints

## One-time setup

### 1. Install dependencies

From the repository root:

```bash
pnpm install
```

If install fails with `ERR_PNPM_IGNORED_BUILDS`, set the package to `true` under `allowBuilds` in [`pnpm-workspace.yaml`](../pnpm-workspace.yaml) (or run `pnpm approve-builds`).

### 2. Environment file

Create a `.env` file at the **repository root** (not inside `artifacts/`). The API server loads it via `--env-file-if-exists=../../.env` (and optionally `../../.env.local`, which overrides).

Minimum variables for local development:

```bash
# API server (required)
PORT=8080
NODE_ENV=development

# Database (required)
DATABASE_URL=postgresql://user:password@host:5432/dbname

# Auth (required — use long random strings, 64+ chars each)
JWT_ACCESS_SECRET=
JWT_REFRESH_SECRET=

# OpenRouter (required for Coach / session AI routes)
AI_INTEGRATIONS_OPENROUTER_BASE_URL=https://openrouter.ai/api/v1
AI_INTEGRATIONS_OPENROUTER_API_KEY=

# Optional: only if you use a remote DB that needs explicit SSL off (local Postgres usually does not)
# DATABASE_SSL=false
```

`SESSION_SECRET` appears in some Replit templates but is **not** used by the current API code; JWT secrets above are what matter.

### 3. Load environment into your shell (each terminal)

Some commands (for example `pnpm --filter @workspace/db run push`) read variables from the **shell**, not from Node’s `--env-file`. Run these from the **repository root** after `.env` exists.

**bash / zsh (macOS, Linux)** — export everything in `.env` for the current session:

```bash
cd /path/to/Daily-Coach
set -a
source .env
set +a
```

(`set -a` marks variables for export; `source .env` loads the file; `set +a` turns that off.)

Or set variables explicitly (paste your real values):

```bash
export PORT=8080
export NODE_ENV=development
export DATABASE_URL='postgresql://user:password@host:5432/dbname'
export JWT_ACCESS_SECRET='your-access-secret'
export JWT_REFRESH_SECRET='your-refresh-secret'
export AI_INTEGRATIONS_OPENROUTER_BASE_URL='https://openrouter.ai/api/v1'
export AI_INTEGRATIONS_OPENROUTER_API_KEY='your-openrouter-key'
```

**Optional — Expo / device overrides** (Terminal 2, or same session before `daily-coach dev`):

```bash
export API_PORT=8080
export API_HOST=192.168.1.42          # your Mac’s LAN IP for a physical phone
export EXPO_PUBLIC_API_URL="http://${API_HOST}:${API_PORT}"
```

Simulator on the same machine:

```bash
export EXPO_PUBLIC_API_URL=http://127.0.0.1:8080
```

**Windows CMD** — same variables, `set` instead of `export` (no quotes needed unless the value contains spaces):

```cmd
cd C:\path\to\Daily-Coach
set PORT=8080
set NODE_ENV=development
set DATABASE_URL=postgresql://user:password@host:5432/dbname
set JWT_ACCESS_SECRET=your-access-secret
set JWT_REFRESH_SECRET=your-refresh-secret
set AI_INTEGRATIONS_OPENROUTER_BASE_URL=https://openrouter.ai/api/v1
set AI_INTEGRATIONS_OPENROUTER_API_KEY=your-openrouter-key
set EXPO_PUBLIC_API_URL=http://127.0.0.1:8080
```

**Windows PowerShell:**

```powershell
$env:PORT = "8080"
$env:NODE_ENV = "development"
$env:DATABASE_URL = "postgresql://user:password@host:5432/dbname"
# ... same names as above
```

Repeat `set -a` / `source .env` / `set +a` (or the `set` / `$env:` block) in **each new terminal** before `db push` or dev servers. The API `start` script still loads root `.env` via Node when you use `pnpm --filter @workspace/api-server run dev`, but loading the shell env keeps `push` and one-off commands consistent.

### 4. Database schema

Push the Drizzle schema to your database (development only). Load `.env` first so `DATABASE_URL` is in the shell:

```bash
set -a && source .env && set +a
pnpm --filter @workspace/db run push
```

Re-run this after schema changes in `lib/db`.

## Running the servers

Use **two terminals**. In each one, `cd` to the repo root and load env (see [§3](#3-load-environment-into-your-shell-each-terminal)). Start the API first so the app can reach it.

### Terminal 1 — API server

```bash
set -a && source .env && set +a   # skip if you already exported vars this session
pnpm --filter @workspace/api-server run dev
```

This builds the server with esbuild, then starts it. On success you should see a log line like `Server listening` with `port: 8080` (or whatever you set in `PORT`).

Health check:

```bash
curl http://127.0.0.1:8080/api/healthz
```

The API must have a working `DATABASE_URL` at startup; otherwise the process exits before listening.

### Terminal 2 — Expo (mobile / web)

```bash
set -a && source .env && set +a
# optional overrides — see §3
# export EXPO_PUBLIC_API_URL=http://192.168.1.42:8080
pnpm --filter @workspace/daily-coach run dev
```

This runs `scripts/start-dev.js`, which:

- Starts an HTTP **proxy** on port **8000** (override with `PORT`)
- Starts **Metro** on port **8001** (`PORT + 1`)
- Sets `EXPO_PUBLIC_API_URL` automatically if you did not define it

Default API target when `EXPO_PUBLIC_API_URL` is unset:

```text
http://<your-lan-ipv4>:8080
```

(`API_PORT` defaults to `8080`; override with `API_HOST` if auto-detection picks the wrong interface.)

### Opening the app

- **iOS Simulator / Android emulator**: Often works with the auto-detected LAN URL. If requests fail:
  ```bash
  export EXPO_PUBLIC_API_URL=http://127.0.0.1:8080
  pnpm --filter @workspace/daily-coach run dev
  ```
- **Physical phone (Expo Go)**: Phone and computer must be on the same Wi‑Fi. Use the LAN IP printed in `[dev] EXPO_PUBLIC_API_URL=...`, or:
  ```bash
  export EXPO_PUBLIC_API_URL=http://192.168.1.42:8080
  pnpm --filter @workspace/daily-coach run dev
  ```
- **Web**: Press `w` in the Expo CLI, or open the URL shown in the terminal (via the proxy on port 8000).

If you change `EXPO_PUBLIC_*` values, the dev script may pass `--clear` to Metro once to avoid stale bundles.

## Optional environment overrides

| Variable | Used by | Purpose |
|----------|---------|---------|
| `PORT` | daily-coach dev | Proxy port (default `8000`) |
| `API_PORT` | daily-coach dev | API port embedded in `EXPO_PUBLIC_API_URL` (default `8080`) |
| `API_HOST` | daily-coach dev | Force API host IP instead of auto LAN detection |
| `EXPO_PUBLIC_API_URL` | Expo app | Full API base URL (no trailing slash) |
| `LOG_LEVEL` | API server | Pino log level (default `info`) |

## Useful workspace commands

```bash
# Typecheck everything
pnpm run typecheck

# Typecheck + build all packages that define a build script
pnpm run build

# Regenerate API client / Zod from OpenAPI (after spec changes)
pnpm --filter @workspace/api-spec run codegen
```

## Troubleshooting

| Symptom | What to check |
|---------|----------------|
| API exits immediately on start | `PORT`, `DATABASE_URL`, JWT secrets, OpenRouter vars in root `.env` |
| `Database health probe failed` | Supabase URL, IP allowlist, SSL; try pooler URL vs direct URL |
| App cannot reach API on a real device | Same Wi‑Fi, correct LAN IP in `EXPO_PUBLIC_API_URL`, firewall allows inbound `8080` on the Mac |
| Stale Expo bundle after env change | Restart dev; script clears cache when `EXPO_PUBLIC_*` fingerprint changes |
| `Use pnpm instead` on install | Use `pnpm install`, not `npm install` / `yarn` |

## Architecture (dev)

```text
Phone / Simulator / Browser
        │
        ▼
  :8000  daily-coach proxy (start-dev.js)
        │
        ├──► :8001  Metro (Expo)
        │
        └──► :8080  Express API (api-server)
                    │
                    └──► PostgreSQL (DATABASE_URL)
                    └──► OpenRouter (AI routes)
```
