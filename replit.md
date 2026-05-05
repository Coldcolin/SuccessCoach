# Daily Success Coach — Workspace

## Overview

pnpm workspace monorepo using TypeScript. Each package manages its own dependencies.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)
- **Mobile**: Expo (React Native) — Expo Router v4
- **AI**: OpenRouter → `openai/gpt-4o-mini` via Replit AI Integration

## Artifacts

### `artifacts/api-server` — Express 5 API Server
- Runs on `$PORT` (proxied at `/api`)
- Routes: `/api/healthz`, `/api/auth/*`, `/api/sessions/*`, `/api/analytics/*`
- Auth: JWT access tokens (15 min) + refresh tokens (7 days), bcrypt password hashing
- DB: Drizzle ORM → `users`, `refresh_tokens`, `daily_sessions` tables
- AI: OpenRouter service for morning coaching and evening evaluation
- Workflow: `artifacts/api-server: API Server`

### `artifacts/daily-coach` — Expo Mobile App
- React Native (Expo SDK 52), Expo Router v4 (file-based routing)
- Auth flow: `(auth)/welcome` → `(auth)/register` | `(auth)/login`
- Main tabs: `(tabs)/index` (Today), `(tabs)/chat` (Coach), `(tabs)/insights`, `(tabs)/profile`
- Auth: JWT stored in AsyncStorage via `AuthContext`
- API calls: manual `fetch` in `services/api.ts` (no Orval hooks — mobile only)
- Fonts: Inter (400, 500, 600, 700) via `@expo-google-fonts/inter`
- Workflow: `artifacts/daily-coach: expo`
- **Expo Workflow Quirk**: The Expo workflow uses a port-monitoring workaround. To start it, call `restartWorkflow({ workflowName: "artifacts/daily-coach: expo", timeout: 3600 })` in background (don't await). The workflow stays running for ~1 hour.
- Dev script: `scripts/start-dev.js` — HTTP proxy on `$PORT`, Metro on `$PORT+1`

## Shared Libraries

| Package | Purpose |
|---|---|
| `@workspace/db` | Drizzle ORM schema + client (users, refresh_tokens, daily_sessions) |
| `@workspace/api-spec` | OpenAPI spec + Orval codegen → `@workspace/api-zod`, `@workspace/api-client-react` |
| `@workspace/api-zod` | Zod schemas generated from OpenAPI spec |
| `@workspace/api-client-react` | React Query hooks + `setBaseUrl` / `setAuthTokenGetter` |
| `@workspace/integrations-openrouter-ai` | OpenRouter AI client via Replit AI Integration |

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)

## Environment Variables / Secrets

- `DATABASE_URL` — PostgreSQL connection string (injected by Replit DB)
- `SESSION_SECRET` — JWT signing secret (stored in Replit Secrets)
- OpenRouter AI key — managed by Replit AI Integration (no env var needed)

## User Flow

1. User opens app → Welcome screen (animated orbs, feature list)
2. Register / Sign In → JWT stored in AsyncStorage
3. **Today tab**: Shows today's session. If none, prompts morning check-in.
4. **Coach tab**: Morning conversation → AI refines up to 5 goals. Evening reflection → AI scores 0–100.
5. **Insights tab**: Streak hero, stats cards (avg score, completion rate, total sessions), weekly bar chart.
6. **Profile tab**: Edit name, notification toggle, sign out.
