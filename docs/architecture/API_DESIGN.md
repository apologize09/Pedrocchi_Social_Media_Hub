# Local API Design

Base URL: `http://127.0.0.1:8787`. Vite dev and preview proxy `/api` to this origin.

This cut is a login-free, single-workspace API. It implements the current repository ports, not the full V2 multi-tenant contract in `docs/V2_API_CONTRACT.md`.

## Envelope

Success:

```json
{ "ok": true, "data": {} }
```

Failure:

```json
{ "ok": false, "error": { "code": "NOT_FOUND", "message": "Post not found" } }
```

Validation errors use HTTP 400 and `VALIDATION_ERROR`. Missing records use 404. A non-empty SQLite database during first import uses 409.

## Health and catalog

| Method | Path | Notes |
|---|---|---|
| GET | `/api/health` | `{ status: "ok", storage: "sqlite" }` |
| GET | `/api/platforms` | youtube, instagram, facebook, tiktok |
| POST | `/api/bootstrap` | Create the local workspace and brand if missing |

## Workspaces and brands

| Method | Path |
|---|---|
| GET | `/api/workspaces` |
| GET | `/api/workspaces/primary` |
| GET | `/api/workspaces/:id` |
| PUT | `/api/workspaces/:id` |
| GET | `/api/brands?workspaceId=` |
| GET | `/api/brands/:id` |
| PUT | `/api/brands/:id` |

## Posts

| Method | Path | Notes |
|---|---|---|
| GET | `/api/posts` | `workspaceId` required; optional `brandId`, `status`, `platform`, `search`, `includeDeleted`, `page`, `pageSize` |
| GET | `/api/posts/:id` | Includes soft-deleted rows |
| POST | `/api/posts` | One platform row |
| PATCH | `/api/posts/:id` | Partial update; `null` clears optional fields |
| POST | `/api/posts/soft-delete` | `{ ids: string[] }` |
| POST | `/api/posts/restore` | `{ ids: string[] }` |
| POST | `/api/posts/:id/duplicate` | Copy stays on the same platform |
| POST | `/api/posts/bulk-update` | `{ ids, patch }` |

Each platform row keeps its own status, schedule, publish time, and URL.

## Supporting records

| Method | Path |
|---|---|
| GET | `/api/metrics?postId=` or `?brandId=` |
| POST | `/api/metrics` |
| GET | `/api/creators?brandId=&includeDeleted=` |
| GET | `/api/creators/:id` |
| PUT | `/api/creators/:id` |
| POST | `/api/creators/:id/soft-delete` |
| GET | `/api/campaigns?brandId=` |
| GET | `/api/campaigns/:id` |
| PUT | `/api/campaigns/:id` |
| GET | `/api/assets?brandId=` |
| GET | `/api/assets/:id` |
| PUT | `/api/assets/:id` |
| GET | `/api/tags?brandId=` |
| GET | `/api/tags/:id` |
| PUT | `/api/tags/:id` |

## Analytics, reports, backup, migration

| Method | Path | Notes |
|---|---|---|
| GET | `/api/analytics?brandId=` | Domain metric totals from current posts and snapshots |
| GET | `/api/reports` | Reports are still composed on the client and are not persisted |
| GET | `/api/backup` | Current `BackupRecords` |
| POST | `/api/backup/restore` | Accepts records or a full version 1/2 backup |
| GET | `/api/migration/status` | Last run and SQLite counts |
| POST | `/api/migration/import` | Idempotent backup import |

OAuth, platform sync, users, and memberships are not implemented.

## Client adapters

`src/infrastructure/repositories/createHttpRepositories.ts` implements `AppRepositories` with `fetch('/api/...')`. Unit tests continue to use Dexie adapters.
