# Dexie / JSON to SQLite Migration

The first API start can copy browser-local IndexedDB data into SQLite. IndexedDB is never deleted by this flow.

## When migration runs

On page load:

1. The app calls `GET /api/health`.
2. If the API is healthy, repositories switch to HTTP.
3. `migrateDexieToSqliteIfNeeded()` checks `GET /api/migration/status`.
4. If SQLite has not recorded a successful migration and Dexie has a workspace, the browser:
   - exports the current JSON backup;
   - downloads `pedrocchi-pre-sqlite-migration.json`;
   - posts the backup to `POST /api/migration/import`.
5. The workspace then bootstraps from SQLite.

If Dexie has no workspace, migration is skipped and SQLite bootstraps a new local workspace.

If import fails, the UI falls back to Dexie for that session. SQLite and IndexedDB both remain available for a later retry.

If SQLite already contains workspace data from an earlier API session, import is skipped. The original IndexedDB copy is left intact, and the operator can restore from the JSON backup if needed.

## Server import steps

`POST /api/migration/import` accepts a schema version 1 or 2 workspace backup.

1. Parse and validate the backup with the existing Zod schemas.
2. Compute or reuse the backup checksum.
3. If `migration_runs` already has that checksum with status `succeeded`, return an idempotent result.
4. Check referential integrity of brands, posts, creators, campaigns, and snapshots.
5. Refuse the import with `409 SQLITE_NOT_EMPTY` when SQLite already has a workspace, unless the previous run for this checksum failed.
6. Copy the current SQLite file into `backups/pre-migrate-<timestamp>.db` when the file exists.
7. Restore records through the same backup restore path used by Settings.
8. Compare exported counts with the source counts.
9. Record a successful `migration_runs` row.

## Rollback

If restore, the forced test failure, or count verification fails:

1. Prisma disconnects.
2. The pre-migrate SQLite file is restored over `data/pedrocchi.db` when a copy exists.
3. Prisma reconnects.
4. The migration run is marked `failed`.
5. The API returns `MIGRATION_FAILED`.

IndexedDB is not modified during rollback.

## JSON backup remains available

Settings export and restore still work:

- `GET /api/backup` returns current records; the client wraps them as a version 2 backup.
- Restore downloads a pre-restore JSON file, then replaces SQLite records after confirmation.

## Operator checklist

1. Start the API and open the app.
2. Confirm the pre-migration JSON download.
3. Confirm planner, analytics, creators, and reports show the migrated records.
4. Export a new JSON backup from Settings.
5. Keep the IndexedDB profile and the downloaded JSON until the SQLite copy has been reviewed.
