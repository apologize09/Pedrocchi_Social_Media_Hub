# Pedrocchi Social Media Hub — Development Document Package
Package: Planning Pack v1.5 | Date: 2026-11-12

This package extends the existing V1.0 baseline: React + TypeScript + Vite + Tailwind, Dexie/IndexedDB behind Repository interfaces, login-free single local workspace, Content Planner, analytics, creators, rule insights and PDF baseline.

## Roadmap
- V1.0: local-first operating workspace.
- V1.5: Excel/CSV import-export, versioned JSON backup/restore, PDF report builder.
- V2.0: backend database, login, workspaces, multiple brands, role-based permissions.
- V3.0: official platform APIs, scheduled data sync, publishing-status reconciliation, evidence-based AI operations analysis.

## Package map
- `PLANNING.md`: Cursor execution protocol and phase gates.
- `docs/PRODUCT_ROADMAP.md`: scope and release acceptance.
- `docs/ARCHITECTURE_EVOLUTION.md`: V1 local-first to V2 SaaS to V3 integrations.
- `docs/DATA_MODEL_EVOLUTION.md`: entities and tenancy/integration schema.
- `docs/V1_5_IMPORT_EXPORT_BACKUP_REPORTS.md`: V1.5 detailed spec.
- `docs/V2_AUTH_MULTI_BRAND_RBAC.md`: auth, tenancy and role matrix.
- `docs/V2_API_CONTRACT.md`: proposed REST API.
- `docs/V3_PLATFORM_INTEGRATIONS.md`: YouTube, Meta and TikTok official API strategy.
- `docs/V3_AI_OPERATIONS_ANALYTICS.md`: AI insight design and guardrails.
- `docs/SECURITY_PRIVACY_COMPLIANCE.md`: security controls.
- `docs/QA_RELEASE_ACCEPTANCE.md`: test matrix.
- `.cursor/rules/`: persistent agent rules.
- `prompts/`: staged Cursor prompts.

## Use
Merge this package into the existing repo; do not overwrite project code. Ask Cursor to audit the current repository against `PLANNING.md` before implementation. Implement one phase at a time.

## Important
Platform API access and publishing capability are not guaranteed. Verify current official documentation, account eligibility, scopes, app review and regional requirements before implementation. No scraping or undocumented endpoints.
