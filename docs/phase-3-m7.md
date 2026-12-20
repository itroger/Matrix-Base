# Phase 3 · M7: Formal Auth (Better Auth) & Web Review Workbench

## Goals

1. Integrate **Better Auth** (`better-auth@1.7.31` + `@better-auth/drizzle-adapter@1.7.31`) inside `apps/api` (Hono) backed by PostgreSQL + Drizzle ORM, keeping `apps/web` completely isolated from direct PostgreSQL access per ADR 0001.
2. Enforce UUID user IDs (`advanced.database.generateId`) compatible with `data_revisions.reviewer_id` (`uuid`) and fail-closed role assignment (`submitter` default, `input: false` preventing privilege escalation on self-registration).
3. Support composite actor resolution (`createCompositeActorResolver`) so interactive Web reviewers authenticate via HTTP-only Better Auth session cookies while automated Python ingestion and CLI pipelines continue using scoped bearer tokens (`REVIEWER_TOKENS`).
4. Build the **Web Review Workbench** (`/review`) to inspect revision queues, detect competing pending claims and active verified head diffs, make terminal `verify`/`reject` decisions, and atomically `publish` records.

## Database Migration

- Added `actor_role` enum (`submitter`, `reviewer`, `admin`) and four Better Auth tables (`auth_users`, `auth_sessions`, `auth_accounts`, `auth_verifications`) in `packages/database/src/schema.ts`.
- Generated and applied SQL migration `packages/database/drizzle/0001_nappy_silvermane.sql`.

## API & Auth Architecture

- `POST/GET /api/auth/*`: Better Auth handler mounted on Hono (`apps/api/src/better-auth.ts`, `apps/api/src/app.ts`); fails closed with `503 AUTH_UNAVAILABLE` if `BETTER_AUTH_SECRET` (<32 chars or unset) is not configured.
- `GET /api/v1/auth/me`: Introspects the caller's resolved `actorId`, `role`, and `authMethod` (`session` or `bearer`).
- `bun run auth:role -- <email> <submitter|reviewer|admin>` (`apps/api/src/promote-role.ts`): Operator CLI to promote or revoke reviewer/admin privileges.
- `apps/web/app/api/auth/[...all]/route.ts` & `apps/web/app/api/v1/[...path]/route.ts`: Next.js Route Handler proxies forwarding cookies and `Set-Cookie` headers between the browser and Hono (`API_BASE_URL`) on the same Web origin without direct database access in Next.js.

## Web Review Workbench (`/review`)

- Built with **Better Auth React Client** (`apps/web/lib/auth-client.ts`), **TanStack Table v9**, and **nuqs** (`?status=pending&entity=all&q=...`).
- Surfaces:
  - Sign-in / self-registration panel and active reviewer session badge.
  - Competing pending claim warnings and side-by-side comparison against the current active verified head value.
  - Stale/missing `supersedesId` warnings before verification.
  - Terminal `Verify`, `Reject` (with mandatory rejection reason), and one-click `Publish record` actions with structured `422 INCOMPLETE_EVIDENCE` feedback.
