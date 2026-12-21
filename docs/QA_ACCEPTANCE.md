# QA Strategy and Release Acceptance

## 1. Quality gates

Required commands (adapt only if repository scripts differ):
- `npm run lint`
- `npm run typecheck`
- `npm run test`
- `npm run build`
- `npm run test:e2e`

No critical failure may be waived silently. Record any approved exception.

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

## 3. Component tests

- Inline editor save/cancel/validation.
- Table filters/sorting/column visibility.
- Bulk action confirmation.
- Import wizard progression and blocking errors.
- Empty/loading/error states.
- Dashboard filter consistency.
- Report preview.

## 4. E2E critical paths

1. Create a post and refresh; verify persistence.
2. Edit a post inline and verify saved state.
3. Filter by platform/status/date.
4. Duplicate a published post; verify published fields are cleared.
5. Soft-delete and undo.
6. Import valid and invalid CSV/XLSX.
7. Export filtered content.
8. Add metric snapshots and verify KPI values.
9. Generate weekly insight and PDF.
10. Export JSON, reset test data, restore backup.

## 5. Performance checks

- Planner remains responsive with 1,000 posts.
- Import of 5,000 rows does not freeze the main thread.
- Analytics aggregation avoids unnecessary repeated full scans.
- Large charts are sampled/aggregated appropriately.
- Avoid unnecessary re-renders in editable table cells.

## 6. Accessibility checks

- Keyboard navigation through primary workflows.
- Visible focus.
- Dialog focus trap/return.
- Screen-reader labels for icon-only actions.
- Color contrast.
- Reduced-motion behavior.
- Chart text alternatives.

## 7. Release checklist

### Product
- [x] All P0 requirements complete (Phases 0–5 delivered on feature branch).
- [x] Empty state and demo data are distinct (`[demo]` marker, preview banner, and Settings loader). An empty workspace is seeded with labeled demo data on first open.
- [x] No login or backend dependency required.
- [x] Data backup warning is visible (Settings + sidebar footer).

### Data correctness
- [x] Views/Reach/Impressions separate.
- [x] Null semantics respected.
- [x] Metric formulas tested.
- [x] Timezone and week start documented (provisional UTC / Monday; see OPEN_QUESTIONS).
- [x] Import does not silently overwrite (preview + strategy + confirm).

### Engineering
- [x] Lint passes.
- [x] Typecheck passes.
- [x] Unit/component tests pass.
- [x] E2E passes (`npm run test:e2e`).
- [x] Production build passes.
- [x] No API secrets in frontend bundle.

### Reporting
- [x] PDF has period and generated time.
- [x] PDF includes metric definitions and caveats.
- [x] Report matches active filters.

## 8. Phase status

### Phase 0 — Foundation
- [x] Vite + React + TypeScript app boots.
- [x] Tailwind tokens and shadcn-style UI foundation present.
- [x] App shell with responsive sidebar/topbar.
- [x] Placeholder routes for Overview, Content Planner, Analytics, Creators, Reports, Settings.
- [x] `npm run lint`, `npm run typecheck`, `npm run test`, `npm run build` scripts exist.
- Note: `npm run test:e2e` is deferred to Phase 6.

### Phase 1 — Domain and persistence
- [x] Domain enums/entities and Zod schemas for Workspace, Brand, Post, MetricSnapshot, Creator, Campaign, Asset, Tag.
- [x] Dexie IndexedDB with schema version 1 and repository ports/adapters.
- [x] Local workspace + Pedrocchi brand bootstrap on first launch.
- [x] JSON backup export and confirmed restore with schema validation/preview.
- [x] UI does not import Dexie directly.
- Provisional defaults: timezone `UTC`, week start Monday (OQ-02/OQ-03). Settings can change both; date-only imports and period ranges use the workspace timezone.

### Phase 2 — Content Planner
- [x] TanStack Table planner with inline edit, filters, sorting, saved views.
- [x] Column visibility/resize, row selection, bulk status/delete.
- [x] Soft delete with undo, duplication, weekly summary, target progress, detail drawer.

### Phase 3 — CSV/XLSX import-export
- [x] CSV/XLSX parse with size/row limits, sheet selection, and column auto-mapping.
- [x] Normalize/validate rows; empty numeric cells stay null; Views/Reach/Impressions stay distinct.
- [x] Duplicate detection with create/update/skip strategies and confirmed commit only.
- [x] Rejected-row CSV download and current-view CSV/XLSX export.
- [x] Import/Export dialog wired into Content Planner; UI does not import Dexie.

### Phase 4 — Overview, Analytics, creator ranking
- [x] Pure metric aggregation with null≠0, weighted rates, coverage, and prior-period comparison.
- [x] Shared date-range/filter model across Overview, Analytics, and Creators.
- [x] Overview KPI cards, trend, platform/content-type breakdown, top posts, upcoming, needs attention.
- [x] Analytics dimensions, engagement breakdown, campaign table, posting frequency, creator ranking.
- [x] Creators directory + ranking with minimum sample-size control; Unassigned retained.
- [x] Empty workspace auto-seeds `[demo]`-tagged sample data; Settings can still load it for Overview/Analytics preview.
- [x] Content-group aware analytics: content-unit counts, multi-platform top content, multi-target achievement, grouped upcoming/attention.

### Phase 5 — Insights & reports
- [x] `InsightProvider` contract with deterministic local-rules provider (no model API keys in browser).
- [x] Rule insights cite evidence, period, sample size, confidence, and caveats.
- [x] Visible adjustable thresholds for cadence / high performer / low engagement / target / coverage / sample size.
- [x] Weekly / monthly / custom report composition with 10 sections matching filters.
- [x] On-screen report preview before export.
- [x] PDF export via browser print (A4 landscape print CSS); export matches current filters.

### Phase 6 — Hardening / release
- [x] Playwright installed with `npm run test:e2e` (desktop Chromium) and `npm run test:e2e:tablet`.
- [x] Critical-path E2E: boot + skip link, create post persistence, import/export Escape dismiss, demo + reports.
- [x] Release-path E2E: soft-delete/undo, import confirm gate, filtered CSV export, overview KPI totals, report PDF print, JSON backup restore.
- [x] Skip link to `#main-content`; dialog/drawer Escape + focus trap (planner drawer, import/export).
- [x] Import limit unit tests (10MB / 10,000 rows).
- [x] Perf smoke: 1,000-post list/group and 5,000-row CSV normalize budgets.
- [x] IndexedDB schema v1 open/reopen smoke (migration baseline).
- [x] README deployment / quality commands updated for E2E.
- Note: Full Chrome/Edge manual matrix and remaining E2E paths (inline edit, duplicate, invalid import file) remain recommended before production cutover.
