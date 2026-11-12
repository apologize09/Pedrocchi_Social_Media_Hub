# Pedrocchi Social Media Hub

A local-first social media content planning and analytics workspace for **YouTube, Instagram, Facebook, and TikTok**.

> Product planning baseline: V1.0  
> Initial operating mode: login-free, single workspace, browser-local persistence  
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

1. **Local-first, API-ready**: V1 stores data in IndexedDB behind repository interfaces.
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
| Local database | Dexie + IndexedDB |
| Validation | Zod |
| Forms | React Hook Form |
| CSV | Papa Parse |
| XLSX | SheetJS |
| Dates | date-fns |
| Tests | Vitest, React Testing Library, Playwright |
| Quality | ESLint, Prettier |

Use current stable compatible releases and commit the lockfile. Do not use floating `latest` dependencies.

## 5. Quick start

V1 local-first workspace (Phases 0–6) runs entirely in the browser with IndexedDB. No login or backend is required.

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:5173/`. Data stays in this browser profile — export JSON backups from **Settings** regularly.

### Quality / release commands

```bash
npm run lint
npm run typecheck
npm run test
npm run build
npm run test:e2e          # Playwright Chromium desktop (builds + preview)
npm run test:e2e:tablet   # Playwright tablet viewport
```

First-time Playwright browsers:

```bash
npx playwright install chromium
```

Optional formatting:

```bash
npm run format
npm run format:check
```

### Deployment notes (static hosting)

1. `npm run build` produces `dist/`.
2. Serve `dist/` as a static site (any CDN / nginx / object storage with SPA fallback to `index.html`).
3. Persistence is **device-local IndexedDB** — not shared across users or machines. Pair with Settings → JSON backup/restore for migration.
4. Do not embed API secrets in the frontend bundle. V1 has no remote API keys.

## 6. Documentation map

- [`docs/PRODUCT_SPEC.md`](docs/PRODUCT_SPEC.md) — product scope, user flows, requirements, acceptance criteria.
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — architecture, layers, adapters, future backend.
- [`docs/DATA_MODEL.md`](docs/DATA_MODEL.md) — entities, relationships, metric semantics, data rules.
- [`docs/API_CONTRACT.md`](docs/API_CONTRACT.md) — future V2 API contract proposal.
- [`docs/UX_DESIGN_SYSTEM.md`](docs/UX_DESIGN_SYSTEM.md) — visual language, layout, interaction, accessibility.
- [`docs/IMPORT_EXPORT.md`](docs/IMPORT_EXPORT.md) — import/export workflows and safety rules.
- [`docs/ANALYTICS_METRICS.md`](docs/ANALYTICS_METRICS.md) — metric definitions and calculation rules.
- [`docs/AI_INSIGHTS_REPORTS.md`](docs/AI_INSIGHTS_REPORTS.md) — insight schema and report design.
- [`docs/ROADMAP.md`](docs/ROADMAP.md) — staged delivery plan.
- [`docs/QA_ACCEPTANCE.md`](docs/QA_ACCEPTANCE.md) — test strategy and release gates.
- [`docs/OPEN_QUESTIONS.md`](docs/OPEN_QUESTIONS.md) — business decisions still requiring confirmation.
- [`docs/ADR/`](docs/ADR/) — architecture decision records.
- [`.cursor/rules/`](.cursor/rules/) — persistent project rules for Cursor.
- [`prompts/`](prompts/) — phase-by-phase Cursor Agent prompts.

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
- Core content workflows work without a backend.
- Data persists after refresh and browser restart.
- Backup and restore have been tested.
- Import errors are visible and recoverable.
- Metric calculations pass unit tests.
- Analytics filters are consistent across pages.
- PDF exports are readable and include data definitions.
- No critical lint, type, test, or build failures remain.
