# Product Roadmap

## V1.0 — Local-first
Single local workspace, no login; spreadsheet-like Content Planner; YouTube/Instagram/Facebook/TikTok; creators, campaigns, tags and assets; manual metric entry and snapshots; Overview, Analytics, creator ranking and rule-based insights. Demo data is clearly labelled. No account connection, automatic sync, auto-publishing or collaboration.

## V1.5 — Data portability and reporting
Confirmed scope: Excel/CSV import and export, data backup, PDF reports.
- CSV and XLSX templates; column mapping; row validation; preview; duplicate detection; skip/update/import-as-new strategy; import summary and error file.
- Versioned JSON full-workspace backup with schema version, app version, export timestamp, record counts and checksum.
- Restore preview, conflict strategy, automatic pre-restore backup, explicit confirmation and integrity verification.
- PDF report builder with date range, platform filters, selectable sections, preview, A4 print layout, page numbers, generated timestamp, data freshness and limitations.
- Local import/export activity history.
Constraints: JSON is the full-fidelity backup; CSV/XLSX are interchange formats. A downloaded backup is user-controlled, not cloud backup. Browser storage can be cleared.

## V2.0 — Team SaaS
Confirmed direction: database, login, multi-brand and multi-role permissions.
- Backend API + relational database.
- User authentication, invitation and session lifecycle.
- Workspace and brand management.
- Memberships and role-based access, enforced server-side.
- Audit logs, shared planner/reports, object storage and background jobs as needed.
- V1.5 JSON migration wizard with preview, conflict resolution and verification.
Proposed roles (must be confirmed): Owner, Admin, Manager, Editor, Analyst, Viewer. Role scope may be workspace-wide or brand-specific; do not assume policy.

## V3.0 — Official platform integrations and AI
- Provider adapter framework and capability registry.
- OAuth, encrypted server-side token vault and token lifecycle.
- Scheduled read-only data sync first; then publishing-status reconciliation where supported.
- Publishing actions only when official API, account type, scopes and review explicitly permit.
- Sync job status, rate-limit backoff, retry, pagination, provenance and error visibility.
- AI analysis grounded in normalized data; recommendations require human approval.

## Cross-cutting requirements
Responsive premium SaaS UI; accessibility; timezone-aware reporting; metric provenance/freshness; recoverability; security/privacy by design.

## Confirm with business owner
Official brand VI; workspace timezone and week boundary; whether brands are client brands or sub-brands; multi-workspace membership; workspace vs brand-level roles; who may connect accounts/approve publishing; KPI definitions; internal vs client-facing reports; retention and hosting region.
