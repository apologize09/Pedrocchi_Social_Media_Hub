# ADR 0004: Local SQLite API behind repository ports

- Status: Accepted
- Date: 2026-12-23

## Context

V1 stored all records in Dexie/IndexedDB. The product now needs a durable local database that can later grow into the V2 backend, while keeping the current React UI and domain model.

## Decision

- Keep one `Post` row per platform.
- Add a login-free Fastify API with Prisma and SQLite.
- Keep repository ports. Runtime uses HTTP adapters when `/api/health` succeeds.
- Keep Dexie for unit tests and as a fallback when the API is unavailable.
- Migrate Dexie data through the existing JSON backup format.
- Never delete IndexedDB during migration.
- Defer users, memberships, and `post_platforms`.

## Alternatives

- Stay on IndexedDB only: simpler, but data remains browser-profile local and harder to operate as a file-backed workspace.
- Jump directly to PostgreSQL and NestJS: closer to the V2 target, heavier than the current local operating mode.
- Split posts into content plus platform tables: cleaner long-term, but it would rewrite planner, import, and metrics before the current model is fully stable.

## Consequences

- Local development now runs an API process in addition to Vite.
- SQLite files and `.env` stay out of git.
- V2 can replace SQLite with PostgreSQL without rewriting pages, provided the repository ports remain the persistence boundary.
