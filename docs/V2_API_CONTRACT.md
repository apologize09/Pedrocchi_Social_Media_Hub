# V2.0 — Proposed REST API Contract

Base `/api/v1`; HTTPS JSON; UTC ISO 8601; secure session strategy. Standard error: `{error:{code,message,details,requestId}}`. Use 200/201/204, 400, 401, 403, 404, 409, 422, 429, 500.

## Identity/workspaces
GET /me; GET/POST /workspaces; GET/PATCH /workspaces/:workspaceId; GET /workspaces/:workspaceId/members; POST /workspaces/:workspaceId/invitations; PATCH/DELETE /members/:membershipId.

## Brands
GET/POST /workspaces/:workspaceId/brands; GET/PATCH /brands/:brandId; POST /brands/:brandId/archive.

## Posts
GET/POST /brands/:brandId/posts; GET/PATCH/DELETE /posts/:postId; POST /brands/:brandId/posts/bulk-update; POST /posts/:postId/duplicate.

## Metrics/reports
GET /brands/:brandId/metrics/summary; GET /brands/:brandId/metrics/trends; POST /brands/:brandId/metrics/import; GET /brands/:brandId/creators; GET /brands/:brandId/campaigns; POST /brands/:brandId/reports; GET /reports/:reportId; GET /reports/:reportId/download.

## V3 route reservation (inactive until implemented)
GET /brands/:brandId/integrations; POST /brands/:brandId/integrations/:platform/connect; GET /integrations/:connectionId/oauth/callback; POST /integrations/:connectionId/disconnect; GET /integrations/:connectionId/sync-runs; POST /integrations/:connectionId/sync.

## AI
POST /brands/:brandId/insights/generate; GET /brands/:brandId/insights; POST /insights/:insightId/feedback.

## Rules
Allow-list sort/filter fields; paginate; tenant-check all reads/writes; idempotency keys for imports/sync/actions; optimistic concurrency for shared edits; OpenAPI + contract tests; never return OAuth secrets.
