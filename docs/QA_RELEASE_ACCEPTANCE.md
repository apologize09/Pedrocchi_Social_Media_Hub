# QA and Release Acceptance

This file is the V1.5 / V2 / V3 test matrix. Current V1.0 / V1.5 implementation status and remaining gaps are recorded in `QA_ACCEPTANCE.md`. Items listed here are required tests, not completed checkboxes.

## V1.5 import/export
Test valid/malformed headers, missing fields, invalid enums/dates, blank/null, negative metrics, duplicates by ID/URL, similar titles, each duplicate strategy, filtered/all exports, UTF-8, formula injection, large files and cancellation.

## Backup/restore
Test round-trip, unsupported schema, corrupt checksum, partial restore, existing-workspace conflicts, missing assets, rollback, nulls and date preservation.

## PDF
Test short/long report, missing metrics, large tables/charts, page breaks, headers/footers, page numbers, demo watermark, Chrome/Edge, timezone and timestamps.

## V2 security
Test anonymous access, cross-tenant access, viewer mutation, brand assignment, bulk unauthorized record, export bypass, invitation expiry/replay, session revocation and secret redaction.

## V3 integrations
Test OAuth state mismatch, token expiry/refresh/revoke, missing scopes, 401/403/404/429/5xx, quota, pagination, duplicate webhook, unknown provider status, retry idempotency, partial metrics and disconnect/token deletion.

## Release gate
No P0/P1 defects; lint/typecheck/unit/integration/E2E/build pass; migration rollback plan; backup restore drill; security review; monitoring/runbook; release notes and known limitations.
