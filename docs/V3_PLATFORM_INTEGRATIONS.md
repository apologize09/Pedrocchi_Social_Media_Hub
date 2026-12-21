# V3.0 — Official Platform Integrations

## Principle
Use current official APIs and approved scopes only. Capability depends on platform, app review, account type, region and permission grants. Maintain a capability registry; never assume parity across platforms.

## YouTube
Potential official products: YouTube Data API and YouTube Analytics API. Verify channel authorization, supported reports/dimensions, metric history, quota and publishing requirements. Do not assume all Studio metrics are exposed.

## Instagram/Facebook
Potential official product: Meta Graph API / Instagram Platform. Verify professional account/Page eligibility, linked Page requirements, permission review, endpoint version and media-specific metric coverage. Personal consumer account support must not be assumed.

## TikTok
Potential products include Login Kit, Display API, Content Posting API and any approved analytics capabilities. Verify app/product access, scopes, review/audit and creator eligibility. Do not bypass restrictions with browser automation.

## Connector stages
1. Verify API product, scopes, app review and test account.
2. OAuth with state validation and PKCE where supported.
3. Encrypted server-side token vault; key rotation; revocation.
4. Read-only account/post/metric sync.
5. Reconcile local posts with external IDs and timestamps.
6. Retrieve publishing status where officially supported.
7. Publishing action only if explicitly eligible and approved; human confirmation and audit.
8. Monitor quotas, errors, sync lag and token expiry.

## Normalized status
draft, scheduled_internal, submission_pending, processing, published, failed, unknown. Preserve providerStatus separately; never map an unknown/transient state to published.

## Reliability
Scheduled jobs; cursor pagination; backoff with jitter; no infinite retry for permission errors; idempotent upserts; SyncRun counters; safe error codes; manual retry; last-success time.

## Per-platform production gate
Official endpoint verified; scopes and app review approved; test and production account tested; quota/rate limits tested; refresh/revoke tested; missing/partial metrics handled; privacy review completed; runbook exists.
