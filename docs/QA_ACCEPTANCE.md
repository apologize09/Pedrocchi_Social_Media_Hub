# QA Strategy and Release Acceptance

This file is the current acceptance record for the stacked V1.0 / V1.5 branch tip. Checkbox state follows source code and executed tests, not earlier phase notes. `RELEASE_AUDIT_REPORT.md` remains a dated snapshot from 2026-12-21 and is not rewritten here.

Last reconciled: 2026-12-23 (Asia/Shanghai). Detail-drawer per-platform save and impressions KPI/report totals are included on this stacked branch.

## 1. Quality gates

Required commands (adapt only if repository scripts differ):
- `npm run lint`
- `npm run typecheck`
- `npm run test`
- `npm run build`
- `npm run test:e2e`

No critical failure may be waived silently. Record any approved exception.

Latest local run on this stack, 2026-12-23: lint 0 errors / 3 existing warnings; typecheck pass; 86 unit tests and 8 SQLite/API tests passed; production build pass; desktop and tablet E2E 10/10.

## 2. Unit tests

### Domain and metrics
- Null vs zero behavior.
- Engagement calculation and coverage.
- Weighted engagement rate.
- Target progress: missing target, missing actual, zero target, >100%.
- Previous period zero behavior.
- Week boundaries and timezone boundaries.
- Cross-platform metric separation.

### Data
- Zod schema parsing.
- Post duplicate behavior.
- Soft delete/restore.
- Snapshot latest-value selection.
- Database migration compatibility.

### Import/export
- CSV quoting and newline handling.
- XLSX sheet selection.
- Date normalization.
- Platform/status mapping.
- Duplicate matching.
- Invalid row reporting.
- JSON backup schema validation.

Covered by the current Vitest suite, including timezone day keys, formula-safe export/reimport, multi-platform round-trip, and backup checksum/count checks.

## 3. Component tests

- Inline editor save/cancel/validation.
- Table filters/sorting/column visibility.
- Bulk action confirmation.
- Import wizard progression and blocking errors.
- Empty/loading/error states.
- Dashboard filter consistency.
- Report preview.

Current component coverage is partial: planner create/detail save, overview KPI labels, reports preview, skip link, and a few cell editors. Inline caption save, bulk delete confirmation, import wizard errors, and dashboard filter consistency are not fully locked by component tests.

## 4. E2E critical paths

Automated today:

1. Create a post and refresh; verify persistence.
2. Soft-delete and undo.
3. Import a valid CSV only after explicit confirmation.
4. Export filtered content.
5. Verify overview KPI totals from seeded published metrics.
6. Open the report preview and trigger PDF print.
7. Export JSON and restore the backup over later workspace changes.

Documented, not yet automated:

- Edit a post inline and verify saved state.
- Filter by platform/status/date.
- Duplicate a published post; verify published fields are cleared.
- Import an invalid CSV/XLSX and download rejected rows.
- Add a metric snapshot in the UI and verify the KPI change.

## 5. Performance checks

- Planner remains responsive with 1,000 posts. Smoke-tested by list/group of 1,000 posts.
- Import of 5,000 rows does not freeze the main thread. Smoke-tested by CSV normalize of 5,000 rows.
- Analytics aggregation avoids unnecessary repeated full scans. Not separately measured.
- Large charts are sampled/aggregated appropriately. Not separately measured.
- Avoid unnecessary re-renders in editable table cells. Not separately measured.

## 6. Accessibility checks

- Keyboard navigation through primary workflows. Partial: skip link, import/export Escape dismiss.
- Visible focus. Not separately audited.
- Dialog focus trap/return. Implemented for planner drawer and import/export; not fully E2E-covered.
- Screen-reader labels for icon-only actions. Not separately audited.
- Color contrast. Not separately audited.
- Reduced-motion behavior. Print/reduced-motion CSS exists; not separately audited.
- Chart text alternatives. Trend chart has no text/table alternative.

## 7. Release checklist

### Product
- [ ] All P0 requirements complete. Remaining product gaps are listed in section 9.
- [x] Empty state and demo data are distinct (`[demo]` marker, preview banner, and Settings loader). Demo data is seeded only when the local workspace is created for the first time.
- [x] No login or backend dependency required.
- [x] Data backup warning is visible (Settings + sidebar footer).

### Data correctness
- [x] Views/Reach/Impressions stay separate in aggregation, coverage, charts, import, and CSV/XLSX export.
- [x] Overview and Analytics KPI cards, plus the report KPI and platform tables, show Impressions totals separately from Views and Reach.
- [x] Null semantics respected.
- [x] Metric formulas tested.
- [x] Workspace timezone and week start are editable in Settings. Date-only imports and period ranges use the workspace timezone. Defaults remain provisional UTC / Monday.
- [x] Import does not silently overwrite (preview + strategy + confirm).
- [x] Multi-platform CSV/XLSX export writes one row per platform post and restores per-platform URL and metrics.
- [x] CSV/XLSX export prefixes formula-like cells; re-import restores values this app prefixed.

### Engineering
- [x] Lint passes.
- [x] Typecheck passes.
- [x] Unit/component tests pass.
- [x] Current E2E suite passes (`npm run test:e2e` and tablet, 10/10).
- [x] Production build passes.
- [x] No API secrets in frontend bundle.
- [ ] `main` contains the application. Origin and GitHub `main` are still the empty initial commit.

### Reporting
- [x] Report preview includes period and generated time.
- [x] Report appendix includes metric definitions and caveats.
- [x] Report matches active filters.
- [ ] PDF/print layout still lacks repeating headers/footers, page numbers, demo watermark, and a data-updated timestamp separate from generated time.

### Backup
- [x] JSON backup includes schemaVersion, appVersion, exportedAt, record counts, and SHA-256 checksum.
- [x] Restore validates schema/checksum/counts, downloads a pre-restore backup, verifies restored counts, and rolls back on failure.
- [x] Legacy schemaVersion 1 backups remain restorable.

## 8. Phase status

### Phase 0 — Foundation
- [x] Vite + React + TypeScript app boots.
- [x] Tailwind tokens and shadcn-style UI foundation present.
- [x] App shell with responsive sidebar/topbar.
- [x] Routes for Overview, Content Planner, Analytics, Creators, Reports, Settings.
- [x] `npm run lint`, `npm run typecheck`, `npm run test`, `npm run build` scripts exist.
- [x] `npm run test:e2e` exists and is part of Phase 6.

### Phase 1 — Domain and persistence
- [x] Domain enums/entities and Zod schemas for Workspace, Brand, Post, MetricSnapshot, Creator, Campaign, Asset, Tag.
- [x] Dexie IndexedDB with schema version 1 and repository ports/adapters.
- [x] Local workspace + Pedrocchi brand bootstrap on first launch.
- [x] JSON backup export and confirmed restore with schema/checksum validation, preview, pre-restore copy, count verification, and rollback.
- [x] UI does not import Dexie directly.
- Provisional defaults: timezone `UTC`, week start Monday (OQ-02/OQ-03). Settings can change both; date-only imports and period ranges use the workspace timezone.

### Phase 2 — Content Planner
- [x] TanStack Table planner with inline title/caption edit, filters, sorting, saved views.
- [x] Column visibility/resize, row selection, bulk status/delete.
- [x] Soft delete with undo, duplication, weekly summary, target progress, detail drawer.
- [x] Detail drawer saves status, schedule, published time, and URL separately for each platform sibling.
- [ ] Planner list-row inline edits still apply one status or date patch to every sibling in a grouped row.

### Phase 3 — CSV/XLSX import-export
- [x] CSV/XLSX parse with size/row limits, sheet selection, and column auto-mapping.
- [x] Normalize/validate rows; empty numeric cells stay null; Views/Reach/Impressions stay distinct.
- [x] Duplicate detection with create/update/skip strategies and confirmed commit only.
- [x] Rejected-row CSV download and current-view CSV/XLSX export.
- [x] Formula-injection protection on CSV/XLSX export and rejected-row download.
- [x] Import/Export dialog wired into Content Planner; UI does not import Dexie.
- [x] URL duplicate matching also requires the same platform when the import row includes a platform.
- [ ] Import commit still writes rows sequentially; a mid-import failure can leave a partial write.
- [ ] URL duplicate matching does not also constrain brand.

### Phase 4 — Overview, Analytics, creator ranking
- [x] Pure metric aggregation with null≠0, weighted rates, coverage, and prior-period comparison.
- [x] Shared date-range/filter model across Overview, Analytics, and Creators.
- [x] Overview KPI cards for content, views, reach, impressions, engagements, weighted rate, and target achievement; trend; platform/content-type breakdown; top posts; upcoming; needs attention.
- [x] Overview and Analytics KPI cards show an Impressions total, kept distinct from Views and Reach.
- [x] Analytics dimensions, engagement breakdown, campaign table, posting frequency, creator ranking.
- [x] Creators directory + ranking with minimum sample-size control; Unassigned retained.
- [x] First workspace creation seeds `[demo]`-tagged sample data; Settings can load it again. Clearing content does not recreate demo data on reload.
- [x] Content-group aware analytics: content-unit counts, multi-platform top content, multi-target achievement, grouped upcoming/attention.
- [ ] Trend chart still plots views, reach, and engagements on one Y axis.

### Phase 5 — Insights & reports
- [x] `InsightProvider` contract with deterministic local-rules provider (no model API keys in browser).
- [x] Rule insights cite evidence, period, sample size, confidence, and caveats.
- [x] Visible adjustable thresholds for cadence / high performer / low engagement / target / coverage / sample size.
- [x] Weekly / monthly / custom report composition with 10 sections matching filters.
- [x] On-screen report preview before export.
- [x] PDF export via browser print (A4 landscape print CSS); export matches current filters.
- [ ] V1.5 print acceptance is incomplete: no repeating header/footer, page numbers, demo watermark, or separate data-updated timestamp.

### Phase 6 — Hardening / release
- [x] Playwright installed with `npm run test:e2e` (desktop Chromium) and `npm run test:e2e:tablet`.
- [x] Critical-path E2E: boot + skip link, create post persistence, import/export Escape dismiss, demo + reports.
- [x] Release-path E2E: soft-delete/undo, import confirm gate, filtered CSV export, overview KPI totals, report PDF print, JSON backup restore.
- [x] Skip link to `#main-content`; dialog/drawer Escape + focus trap (planner drawer, import/export).
- [x] Import limit unit tests (10MB / 10,000 rows).
- [x] Perf smoke: 1,000-post list/group and 5,000-row CSV normalize budgets.
- [x] IndexedDB schema v1 open/reopen smoke (migration baseline).
- [x] README deployment / quality commands updated for E2E.
- [ ] Remaining E2E paths: inline edit, platform/status/date filters, duplicate published post, invalid import file.
- [ ] Full Chrome/Edge manual matrix, contrast audit, and chart text alternatives.

## 9. Known remaining gaps

These items are implemented incompletely or only as known limitations. They are not V2 scope.

1. PDF is browser print. Missing repeating headers/footers, page numbers, demo watermark, and data-updated time.
2. Settings can edit timezone and week start, and can reload demo data. There is no one-click clear-demo or reset-workspace action.
3. Planner list-row inline edits still apply one status or date patch to every sibling in a grouped row. Detail-drawer save now keeps those fields per platform.
4. Import commit is not wrapped in one transaction.
5. Trend chart uses a shared Y axis for views, reach, and engagements.
6. Single-page `posts.list` still caps at 10,000 rows; full-load paths paginate.
7. Production main bundle is larger than 500 kB.
8. `main` does not yet contain application code.

Release to empty `main` still requires an explicit merge decision after this stack is reviewable. This document does not authorize that merge.
