# Security, Privacy and Compliance

## V1.5
Validate upload type and size; treat spreadsheet cells as untrusted; protect CSV/XLSX exports from formula injection (`=`, `+`, `-`, `@` prefixes where applicable); do not execute macros/formulas/scripts; validate backup schema/checksum; disclose before sending local data to AI services.

## V2
HTTPS; secure sessions; CSRF protection where applicable; rate limiting; server-side RBAC; tenant isolation; parameterized queries; encrypt backups and sensitive fields; redact logs; audit privileged actions; define retention/deletion/export; test restore drills.

## V3
OAuth state validation and PKCE where supported; least privilege; server-side KMS/envelope encryption; token rotation/revocation; no token logging; webhook signature validation where provided; replay protection; obey API terms, quotas and data-use policies; no scraping or undocumented endpoints.

## Privacy review
Identify creator/account personal data; document purpose and lawful basis with business owner; retention/deletion; hosting region and cross-border transfer; user access/export/deletion; review AI processor terms before transmitting client data.
