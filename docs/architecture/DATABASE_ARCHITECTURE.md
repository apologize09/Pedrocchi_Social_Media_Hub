# Database Architecture

This document describes the first SQLite cut of Pedrocchi Social Media Hub. React pages, application use cases, and domain rules stay in place. Persistence moves behind the existing repository ports.

## Goals

- Keep the current business model: one `Post` row per platform, grouped by `contentGroupId`.
- Serve a login-free, single-workspace local API.
- Preserve Dexie/IndexedDB until a SQLite migration has been verified.
- Keep JSON backup and restore.

## Runtime layers

```text
React Pages / Components
        |
        v
Application Use Cases
        |
        v
Repository Ports
        |
        +--> HTTP adapters  --> Fastify API --> Prisma --> SQLite
        |
        +--> Dexie adapters --> IndexedDB   (unit tests, API fallback)
```

The composition root in `src/app/services.ts` probes `GET /api/health`. If the API is healthy, the UI uses HTTP repositories. If the API is unavailable, or `VITE_DATA_BACKEND=dexie`, or the process is running unit tests, the UI stays on Dexie.

## Storage

| Item | Location |
|---|---|
| SQLite file | `data/pedrocchi.db` (gitignored) |
| Prisma schema | `prisma/schema.prisma` |
| Default `DATABASE_URL` | `file:../data/pedrocchi.db` relative to `prisma/` |
| Pre-migrate SQLite copies | `backups/` (gitignored) |
| Browser source data | IndexedDB database `pedrocchi-social-media-hub` |

Prisma Client talks to SQLite. Foreign keys are enabled with `PRAGMA foreign_keys = ON` when the API starts.

## Tables

| Table | Role |
|---|---|
| `workspaces` | Single local workspace |
| `brands` | Brand records belonging to a workspace |
| `content_groups` | Sibling platform rows that share one planning item |
| `posts` | One row per platform, matching the current domain `Post` |
| `metric_snapshots` | Append-only metric history |
| `creators` | Creator directory, including soft-deleted rows |
| `campaigns` | Campaign records |
| `assets` | Asset metadata |
| `tags` | Brand-scoped tags |
| `migration_runs` | Idempotent Dexie/JSON → SQLite import history |

Deferred for later releases: users, memberships, social accounts, persisted reports.

## Mapping rules

- Domain timestamps remain ISO 8601 strings. SQLite stores them as `DateTime`.
- Optional domain fields are omitted in JSON when empty and stored as SQL `NULL`.
- `hashtags`, `assetIds`, `assetLinks`, `targetMetrics`, and `platformHandles` are JSON columns.
- Soft-deleted posts keep `deletedAt` and stay out of default lists.
- Metric snapshots are insert-only.

## Isolation and integrity

- Every business row except workspace-level records carries `workspaceId` and `brandId`.
- Foreign keys cascade from workspace/brand/post to dependent rows.
- Post `campaignId` and `creatorId` are set null if the referenced row is removed.
- Migration import checks workspace, brand, creator, campaign, post, and snapshot consistency before writing.

## What this cut does not change

- No login, users, or RBAC.
- No split of posts into `posts` + `post_platforms`.
- No deletion of IndexedDB after migration.
- JSON backup schema version 2, including checksum and counts, remains supported.
