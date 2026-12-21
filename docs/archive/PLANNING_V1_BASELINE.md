# Cursor Planning — Pedrocchi Social Media Hub

This file is the execution control document for Cursor Agent. It translates product intent into bounded engineering work.

## Mission

Build a dependable local-first social media operations workspace. Deliver a complete V1 content-to-insight workflow before introducing backend complexity.

## Non-negotiable constraints

- V1 has no login and no server dependency for core CRUD.
- IndexedDB is accessed only through infrastructure repositories.
- UI components must not import Dexie or directly access browser storage.
- `scheduledAt` and `publishedAt` are separate.
- Views, Reach, and Impressions are separate metrics.
- Missing metrics are `null`, never silently converted to zero.
- Imports are previewed and validated before writes.
- Destructive operations are reversible where practical.
- AI insights must include evidence, sample size, period, and caveats.
- Never claim platform API sync or publishing exists until implemented and verified.
- Do not add business rules or brand identity assets that the owner has not confirmed.

## Execution protocol

For every phase:

1. Read the relevant docs and rules.
2. Inspect the current implementation before editing.
3. Write a short implementation plan.
4. Identify files to create/change.
5. Implement the smallest coherent slice.
6. Add/update tests.
7. Run lint, typecheck, tests, and build.
8. Fix failures; do not conceal or skip them.
9. Update documentation and `docs/QA_ACCEPTANCE.md`.
10. Report completed work, test output, limitations, and next phase.

Do not proceed to the next phase if a release gate is failing without explicit approval.

## Phase gates

| Phase | Deliverable | Exit gate |
|---|---|---|
| 0 | Repo audit, app shell, design tokens, routing, tooling | App boots; lint/typecheck/build pass |
| 1 | Domain types, Zod schemas, Dexie, migrations, repositories | Persistence and JSON backup/restore tested |
| 2 | Content Planner CRUD and spreadsheet interactions | Core editing/filtering/bulk workflows pass |
| 3 | CSV/XLSX import and export | Preview, validation, duplicate strategy pass |
| 4 | Overview, Analytics, creator ranking | Metric calculations verified against fixtures |
| 5 | Rule insights, report builder, PDF | Evidence-backed insight and readable PDF pass |
| 6 | E2E, performance, accessibility, release docs | All release gates pass |

## Work breakdown and dependencies

### Phase 0 — Foundation
- Audit repository and existing conventions.
- Confirm Vite/React/TypeScript setup.
- Configure Tailwind and shadcn/ui.
- Add router and App Shell.
- Add design tokens and responsive navigation.
- Add lint, formatting, typecheck, and test scripts.
- Create placeholder routes for all planned pages.

Dependency: none.

### Phase 1 — Domain and persistence
- Define platform, post status, content type, metric key enums.
- Define Post, MetricSnapshot, Creator, Campaign, Asset, Tag, Workspace, Brand.
- Add Zod schemas and safe parsing.
- Add Dexie database and versioned migrations.
- Add repository interfaces and IndexedDB adapters.
- Add local workspace/brand bootstrap.
- Add JSON export/import backup with schema version and confirmation.
- Add repository and schema tests.

Dependency: Phase 0.

### Phase 2 — Content Planner
- Implement post list query and pagination.
- Implement table columns and cell editors.
- Add keyboard interactions and save state.
- Add search, filters, sorting, saved views.
- Add row selection and bulk actions.
- Add soft delete and undo.
- Add duplication rules.
- Add weekly summary and metric progress cell.
- Add post detail drawer.

Dependency: Phase 1.

### Phase 3 — Import/export
- Build CSV/XLSX parsing adapters.
- Build field mapping and normalization.
- Build validation report and row preview.
- Build duplicate detection and import strategies.
- Commit import in a controlled transaction/batch.
- Export filtered rows to CSV/XLSX.
- Test malformed files, date formats, duplicate cases, large imports.

Dependency: Phase 1; UI integration depends on Phase 2.

### Phase 4 — Analytics
- Implement pure metric aggregation functions.
- Implement date range and filter model shared across pages.
- Build Overview KPI cards and trends.
- Build platform/content type comparisons.
- Build creator ranking with sample-size controls.
- Build top posts and data coverage indicators.
- Test null handling, date boundaries, weighted rates, and platform breakdown.

Dependency: Phase 1 and useful data from Phase 2/3.

### Phase 5 — Insights and reports
- Define InsightProvider contract.
- Implement deterministic local rule insights.
- Define structured insight evidence and confidence.
- Build weekly/monthly report composition.
- Build report preview and PDF export.
- Verify print layout and report/filter consistency.

Dependency: Phase 4.

### Phase 6 — Hardening
- Add Playwright E2E coverage.
- Test Chrome/Edge desktop and tablet behavior.
- Verify keyboard accessibility and focus management.
- Verify 1,000+ post table behavior and 5,000-row import handling.
- Check backup/restore and IndexedDB migration.
- Finalize README, deployment instructions, QA report.

Dependency: all previous phases.

## Definition of done

A task is not complete merely because the UI renders. It is complete when:
- TypeScript types are correct and no `any` is introduced without a documented reason.
- Loading, empty, error, and success states are handled.
- Validation is performed at the boundary.
- Business calculations are pure and unit-tested.
- No secret is embedded in client code.
- The relevant docs are updated.
- All applicable quality commands pass.

## Cursor response format after each phase

Cursor should report:

1. Summary of changes.
2. Files created/modified.
3. Decisions made and assumptions.
4. Tests and exact command results.
5. Known limitations.
6. Risks or owner decisions required.
7. Recommended next bounded task.
