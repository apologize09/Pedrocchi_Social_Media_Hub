# V2.0 — Authentication, Multi-brand and RBAC

## Tenancy
User -> WorkspaceMembership -> Workspace -> Brand -> brand-scoped resources. A user may belong to multiple workspaces only if confirmed. Every tenant-owned query must be workspace-scoped; brand data must also be brand-scoped.

## Authentication
Email/password or managed OIDC provider (decision pending); verification, reset, secure logout, session rotation, invitation onboarding, rate limiting and optional MFA for privileged roles. Prefer secure httpOnly cookies over localStorage-held session secrets.

## Proposed role matrix (confirm before production)
| Role | Workspace settings | Members | Brand | Content | Metrics | Reports |
|---|---|---|---|---|---|---|
| Owner | Full | Full | Full | Full | Full | Full |
| Admin | Most | Manage | Full | Full | Full | Full |
| Manager | No | No | Assigned | Full | Full | Full |
| Editor | No | No | Read | Create/edit | Read | View |
| Analyst | No | No | Read | Read | Read | Create/export |
| Viewer | No | No | Read | Read | Read | View |

## Permission keys
workspace.read/update/delete; member.read/invite/update_role/remove; brand.read/create/update/archive; post.read/create/update/delete/publish_request; metric.read/import/sync; report.read/create/export; integration.read/connect/disconnect; audit.read.

## Authorization
Deny by default. Check membership and brand assignment on every request. Never trust client-supplied workspaceId/brandId. Bulk operations authorize every record. Export/report endpoints obey same access rules. Integration and publishing actions require explicit permission. Owner transfer requires re-authentication and audit event.

## Audit
Record invitations, membership/role changes, brand changes, imports/exports/restores, integration connect/disconnect, sync and publish requests, report generation/download. Never log secrets.

## Migration
Sign in -> create/select workspace -> upload V1.5 JSON -> preview source and counts -> map workspace/brands -> resolve conflicts -> batch import -> verify counts/checksum -> preserve original local copy.

## Acceptance
Cross-tenant requests fail closed; role matrix tested at API layer; IDOR and bulk bypass prevented; invitation expiry/replay tested; sessions revocable; audit logs redact secrets.
