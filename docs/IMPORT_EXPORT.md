# Import and Export Specification

## 1. Supported formats

Import:
- CSV
- XLSX

Export:
- CSV for filtered content rows.
- XLSX for structured content and metric data.
- JSON for full workspace backup/restore.
- PDF for human-readable performance reports (see AI_INSIGHTS_REPORTS.md).

## 2. Import wizard

1. Select file.
2. Validate extension, MIME where available, and file size.
3. Select worksheet for XLSX.
4. Detect header row.
5. Map source columns to application fields.
6. Normalize dates, platform names, statuses, content types, and metric keys.
7. Preview first rows and total row count.
8. Validate required fields and data types.
9. Detect duplicates.
10. Choose create, update matched, or skip duplicate.
11. Review final counts.
12. Confirm and execute.
13. Display result summary and downloadable rejected rows.

## 3. Validation levels

### Error — blocks row import
- Missing title/platform for a new post.
- Unknown platform that cannot be mapped.
- Invalid date that cannot be parsed.
- Negative or non-finite metric.
- Invalid required relationship.
- Duplicate primary/external identifier conflict.

### Warning — user may confirm
- Unknown optional content type mapped to Other.
- Missing creator or campaign.
- Published record missing URL.
- Missing metric fields.
- Date interpreted using a fallback format.
- Duplicate candidate based on title/platform/date similarity.

## 4. Duplicate strategy

Preferred matching order:
1. External source ID, if present.
2. Post URL.
3. Stable import key supplied by user.
4. Candidate match on normalized title + platform + scheduled/published date.

Never silently overwrite. Show match reason and existing record summary.

## 5. Safety

- Never execute formulas, macros, HTML, or JavaScript from uploaded files.
- CSV/XLSX exports prefix cells that start with `=`, `+`, `-`, `@`, tab, or carriage return so spreadsheet apps treat them as text. Re-import restores the original value.
- Treat all imported strings as untrusted text.
- Enforce configurable size and row limits; initial defaults: 10 MB and 10,000 rows.
- Validate all rows before committing.
- Use transaction/batched writes and report partial failures accurately.
- Do not import arbitrary file paths or local file references as trusted assets.
- Do not auto-fetch remote URLs during import.

## 6. Export rules

- Export respects active filters and visible columns when user chooses “current view”.
- Full export option includes all non-deleted records and relevant metric snapshots.
- Include a generated timestamp and selected filters in metadata where format permits.
- JSON backup includes schema version, app version, export timestamp, record counts and checksum.
- Restore must validate the complete payload, checksum and counts, then preview counts before replacing.
- Confirming restore downloads a pre-restore backup of the current workspace, writes the incoming backup, then verifies restored counts. A failed verification rolls the workspace back.
- Never silently wipe current data during restore.

## 7. Acceptance tests

- UTF-8 and common spreadsheet encodings.
- Quoted CSV cells containing commas/newlines.
- Date format ambiguity.
- Date-only values are stored as midnight in the workspace timezone.
- Empty numeric cells remain null.
- Duplicate create/update/skip.
- Invalid rows are downloadable.
- Large import does not freeze the UI.
- Exported data can be re-imported without unintended duplicates.
- Formula-like titles and captions export as text and round-trip without executing.
