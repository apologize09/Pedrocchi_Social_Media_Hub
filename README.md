# Pedrocchi Social Media Hub

A local-first social media content planning and analytics workspace for **YouTube, Instagram, Facebook, and TikTok**.

> Product planning baseline: V1.0  
> Initial operating mode: login-free, single workspace, local persistence  
> Current storage: SQLite via a local Fastify API, with Dexie/IndexedDB kept as fallback  
> Future direction: multi-brand, team collaboration, role-based access, official platform integrations

## 1. What this product does

Pedrocchi Social Media Hub centralizes social content operations in one workspace:

- Plan and manage posts across four social platforms.
- Edit content in a spreadsheet-style planner.
- Track planned and actual publishing dates and statuses.
- Import/export operational data.
- Review platform, content-type, campaign, and creator performance.
- Generate evidence-based operational insights and PDF reports.

V1 is an operations and reporting workspace. It is **not** an auto-publishing product and does not claim live platform data synchronization.

## 2. Product principles

1. **Local-first, API-ready**: persistence stays behind repository interfaces. The current local cut stores data in SQLite when the API is available, and falls back to IndexedDB otherwise.
2. **Metric integrity**: Views, Reach, and Impressions remain distinct.
3. **No false data**: missing values are `null`, not zero; demo data is visibly marked.
4. **Human confirmation**: imports, destructive actions, and AI-generated recommendations require review.
5. **Progressive delivery**: ship the content-management loop before adding collaboration and platform APIs.
6. **Modular monolith later**: when a backend is needed, prefer a modular Node/NestJS application over premature microservices.

## 3. V1 scope

### Included
- Login-free single local workspace and Pedrocchi brand context.
- Content Planner with inline editing, filtering, sorting, column visibility, row selection, bulk actions, duplication, soft deletion, and undo.
- Weekly planning and publishing summaries.
- CSV/XLSX import wizard with mapping, validation, duplicate detection, and import preview.
- CSV/XLSX/JSON export and backup/restore.
- Overview dashboard and Analytics.
- Creator directory and creator ranking.
- Rule-based local insights with evidence and caveats.
- PDF report preview/export.
- Responsive desktop-first SaaS interface.

### Explicitly excluded
- Authentication, registration, and password reset.
- Multi-user collaboration and server-side permissions.
- Automatic publishing or scheduling to social platforms.
- Scraping or unofficial platform data collection.
- Claims of real-time data synchronization.
- AI API keys in browser code.

## 4. Recommended stack

| Area | V1 choice |
|---|---|
| App | React + TypeScript + Vite |
| UI | Tailwind CSS + shadcn/ui |
| Table | TanStack Table |
| Charts | Recharts |
| State | Zustand |
| Local database | SQLite + Prisma; Dexie + IndexedDB fallback |
| Validation | Zod |
| Forms | React Hook Form |
| CSV | Papa Parse |
| XLSX | SheetJS |
| Dates | date-fns |
| Tests | Vitest, React Testing Library, Playwright |
| Quality | ESLint, Prettier |

Use current stable compatible releases and commit the lockfile. Do not use floating `latest` dependencies.

## 5. Quick start

The local workspace still needs no login. `npm run dev` starts the Fastify API and the Vite app together.

```bash
cp .env.example .env
npm install
npx prisma generate
npm run db:migrate
npm run dev
```

Open `http://127.0.0.1:5173/`. The API listens on `http://127.0.0.1:8787` and stores data in gitignored `data/pedrocchi.db`. If the API is unavailable, the browser falls back to IndexedDB. The first local workspace is seeded with labeled `[demo]` sample data so Overview and Analytics can be previewed immediately. Clearing that data does not recreate it on reload; use **Settings → Load demo data** to seed again. Export JSON backups from **Settings** regularly. IndexedDB is not deleted when data is copied into SQLite.

Set `VITE_DATA_BACKEND=dexie` to keep the browser on IndexedDB even when the API is running. Use `npm run dev:web` for the frontend only.

### Quality / release commands

```bash
npm run lint
npm run typecheck
npm run test              # unit tests, then SQLite/API integration tests
npm run test:server       # SQLite/API integration tests only
npm run build
npm run test:e2e          # Playwright Chromium desktop (API + builds + preview)
npm run test:e2e:tablet   # Playwright tablet viewport
```

E2E covers boot/navigation, post persistence, import confirm, filtered CSV export, delete/undo, overview KPI totals, report PDF print, and JSON backup restore. The E2E API uses gitignored `data/e2e.db`.


First-time Playwright browsers:

```bash
npx playwright install chromium
```

Optional formatting:

```bash
npm run format
npm run format:check
```

### Deployment notes (local SQLite)

1. `npm run build` produces `dist/` and typechecks the API.
2. Run `npm run db:migrate`, start `tsx server/index.ts`, and serve the frontend with `/api` proxied to port `8787`.
3. Persistence is the local SQLite file, with IndexedDB fallback. Pair with Settings → JSON backup/restore.
4. Do not embed API secrets in the frontend bundle. This cut has no remote API keys and must not be exposed as a public unauthenticated service.
5. See [`docs/architecture/SQLITE_DEPLOYMENT.md`](docs/architecture/SQLITE_DEPLOYMENT.md).

## 6. Documentation map

### V1.0 baseline
- [`docs/PRODUCT_SPEC.md`](docs/PRODUCT_SPEC.md) — product scope, user flows, requirements, acceptance criteria.
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — architecture, layers, adapters, future backend.
- [`docs/architecture/DATABASE_ARCHITECTURE.md`](docs/architecture/DATABASE_ARCHITECTURE.md) — SQLite architecture.
- [`docs/architecture/DATABASE_ERD.md`](docs/architecture/DATABASE_ERD.md) — SQLite ERD.
- [`docs/architecture/DATABASE_MIGRATION.md`](docs/architecture/DATABASE_MIGRATION.md) — Dexie/JSON to SQLite migration.
- [`docs/architecture/API_DESIGN.md`](docs/architecture/API_DESIGN.md) — local REST API.
- [`docs/architecture/SQLITE_DEPLOYMENT.md`](docs/architecture/SQLITE_DEPLOYMENT.md) — local SQLite runbook.
- [`docs/DATA_MODEL.md`](docs/DATA_MODEL.md) — entities, relationships, metric semantics, data rules.
- [`docs/UX_DESIGN_SYSTEM.md`](docs/UX_DESIGN_SYSTEM.md) — visual language, layout, interaction, accessibility.
- [`docs/IMPORT_EXPORT.md`](docs/IMPORT_EXPORT.md) — import/export workflows and safety rules.
- [`docs/ANALYTICS_METRICS.md`](docs/ANALYTICS_METRICS.md) — metric definitions and calculation rules.
- [`docs/AI_INSIGHTS_REPORTS.md`](docs/AI_INSIGHTS_REPORTS.md) — insight schema and report design.
- [`docs/ROADMAP.md`](docs/ROADMAP.md) — staged delivery plan (V1 baseline).
- [`docs/QA_ACCEPTANCE.md`](docs/QA_ACCEPTANCE.md) — V1 test strategy, current checkbox status, and remaining gaps.
- [`docs/OPEN_QUESTIONS.md`](docs/OPEN_QUESTIONS.md) — business decisions still requiring confirmation.
- [`docs/ADR/`](docs/ADR/) — architecture decision records.

### V1.5 / V2 / V3 evolution (Development Docs v1.5)
- [`PLANNING.md`](PLANNING.md) — current Cursor execution protocol (phases 0–12).
- [`PACKAGE_MANIFEST.json`](PACKAGE_MANIFEST.json) — docs package inventory.
- [`docs/DEVELOPMENT_PACKAGE_README.md`](docs/DEVELOPMENT_PACKAGE_README.md) — planning pack README.
- [`docs/PRODUCT_ROADMAP.md`](docs/PRODUCT_ROADMAP.md) — V1.0 → V3.0 scope and acceptance.
- [`docs/ARCHITECTURE_EVOLUTION.md`](docs/ARCHITECTURE_EVOLUTION.md) — local-first → SaaS → integrations.
- [`docs/DATA_MODEL_EVOLUTION.md`](docs/DATA_MODEL_EVOLUTION.md) — tenancy / integration schema evolution.
- [`docs/V1_5_IMPORT_EXPORT_BACKUP_REPORTS.md`](docs/V1_5_IMPORT_EXPORT_BACKUP_REPORTS.md) — V1.5 portability & PDF.
- [`docs/V2_AUTH_MULTI_BRAND_RBAC.md`](docs/V2_AUTH_MULTI_BRAND_RBAC.md) — auth, tenancy, roles.
- [`docs/V2_API_CONTRACT.md`](docs/V2_API_CONTRACT.md) — proposed REST API.
- [`docs/V3_PLATFORM_INTEGRATIONS.md`](docs/V3_PLATFORM_INTEGRATIONS.md) — official API strategy.
- [`docs/V3_AI_OPERATIONS_ANALYTICS.md`](docs/V3_AI_OPERATIONS_ANALYTICS.md) — AI ops guardrails.
- [`docs/SECURITY_PRIVACY_COMPLIANCE.md`](docs/SECURITY_PRIVACY_COMPLIANCE.md) — security controls.
- [`docs/QA_RELEASE_ACCEPTANCE.md`](docs/QA_RELEASE_ACCEPTANCE.md) — release test matrix.

### Cursor agent assets
- [`.cursor/rules/`](.cursor/rules/) — persistent project rules.
- [`prompts/`](prompts/) — V1 phase prompts + V1.5/V2/V3 staged prompts.
- [`PACKAGE_CONTENTS.md`](PACKAGE_CONTENTS.md) — full inventory of synced packages.

## 7. How to work with Cursor

1. Open the project root in Cursor.
2. Ask the Agent to read `README.md`, `docs/PRODUCT_SPEC.md`, `docs/ARCHITECTURE.md`, and all applicable `.cursor/rules`.
3. Start with `prompts/00_REPOSITORY_AUDIT.md`.
4. Implement one phase at a time. Do not ask Cursor to build the entire application in one pass.
5. At the end of each phase, require lint, typecheck, tests, and production build.
6. Update docs and ADRs whenever a confirmed architecture or business decision changes.

### First Cursor instruction

```text
Read README.md, docs/PRODUCT_SPEC.md, docs/ARCHITECTURE.md,
docs/DATA_MODEL.md, docs/ROADMAP.md, and all applicable .cursor/rules.
Inspect the existing repository before changing files.
Start with prompts/00_REPOSITORY_AUDIT.md only.
Do not implement the entire product in one pass.
Report conflicts, assumptions, risks, and a phase-by-phase plan first.
```

## 8. Product decisions that must not be guessed

The following are intentionally configurable or unresolved:
- Official Pedrocchi brand colors, typography, and logo assets.
- Brand reporting timezone and week start.
- Whether the primary target metric is Views, Reach, or Impressions per platform.
- Creator definition (employee, freelancer, agency, or mixed).
- Whether paid media metrics such as spend, CPM, CPC, and ROAS are in scope.
- Whether reports are internal-only or client-facing.

Until confirmed, use neutral defaults and label them as provisional. See [`docs/OPEN_QUESTIONS.md`](docs/OPEN_QUESTIONS.md).

## 9. Release definition

V1 is ready only when:
- Core content workflows work against the local API, with IndexedDB fallback if the API is down.
- Data persists after refresh and process restart.
- Backup and restore have been tested.
- Import errors are visible and recoverable.
- Metric calculations pass unit tests.
- Analytics filters are consistent across pages.
- PDF exports are readable and include data definitions.
- No critical lint, type, test, or build failures remain.
