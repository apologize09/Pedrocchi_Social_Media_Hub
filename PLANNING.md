# Cursor Planning — Pedrocchi Social Media Hub

## Mission
Deliver V1.0 local-first core, V1.5 data portability, V2.0 team SaaS, then V3.0 official platform integrations and AI-assisted operations.

## Non-negotiable constraints
1. V1.0/V1.5 remain login-free and local-first; no server required for core CRUD.
2. UI never accesses IndexedDB directly; use application services and Repository interfaces.
3. V2 permissions are enforced server-side, not only in the UI.
4. `scheduledAt` and `publishedAt` are distinct.
5. Views, Reach, Impressions and Watch Time are distinct; unknown values remain `null`.
6. Every metric records platform, source, unit, period and retrieval time where available.
7. Imports require parsing, mapping, validation, preview, duplicate detection and confirmation.
8. Restore requires preview, pre-restore backup, explicit confirmation and integrity verification.
9. OAuth secrets never enter browser storage, logs, reports or client bundles.
10. Use official APIs only; no scraping or undocumented endpoints.
11. Never claim live sync or auto-publishing until verified with approved credentials.
12. AI insights include evidence, sample size, period, freshness, confidence and caveats; actions require human approval.

## Execution protocol
Read docs and rules; inspect the repository; report current state and gaps; propose file-level plan; implement the smallest coherent slice; add tests; run lint/typecheck/test/build; fix failures; update docs; report changed files, test results and limitations. Do not advance past a failing release gate without approval.

## Phase gates
| Phase | Deliverable | Exit gate |
|---|---|---|
| 0 | Repo audit, shell, routing, design tokens | App boots; lint/typecheck/build pass |
| 1 | Domain, Dexie, repositories, JSON backup foundation | CRUD and backup round-trip tests pass |
| 2 | Content Planner | Editing, filters, bulk actions and undo pass |
| 3 | CSV/XLSX import-export | Mapping, validation, duplicate and round-trip tests pass |
| 4 | Analytics and creator ranking | Calculations verified against fixtures |
| 5 | AI/rule insights and PDF | Evidence and print/PDF acceptance pass |
| 6 | V1.5 hardening | E2E, restore, browser and performance gates pass |
| 7 | V2 API/database and migration | API-backed repository contract tests pass |
| 8 | V2 auth, workspace, brand and RBAC | Tenant isolation and role tests pass |
| 9 | V2 audit/collaboration operations | Audit and recovery gates pass |
| 10 | V3 provider framework + first connector | OAuth, token security and sync reliability pass |
| 11 | More connectors and publishing status | Per-platform compliance gates pass |
| 12 | AI operations analysis | Grounded output and human approval pass |

## Recommended sequence
V1.5: freeze canonical schema/template -> CSV -> XLSX -> mapping/duplicates -> JSON backup/restore -> PDF preview/export -> hardening.
V2: backend modular monolith -> auth -> workspace/brand tenancy -> RBAC -> migration wizard -> audit logs.
V3: capability registry -> one approved provider -> read-only sync -> status reconciliation -> other providers -> AI analysis.
