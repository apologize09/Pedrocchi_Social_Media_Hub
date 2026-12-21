# V1.5 — Import, Export, Backup and PDF

## CSV
Export current filtered rows or all rows; UTF-8; stable headers; ISO dates; unknown metrics blank, not zero. Import flow: select -> parse -> map columns -> validate -> preview valid/warning/error rows -> detect duplicates -> choose strategy -> confirm -> summary and downloadable error CSV.

## XLSX workbook template
Sheets: Posts, Metrics, Creators, Campaigns, README. README defines template version, field names, enums, date format and metric units. Do not trust workbook formatting/formulas for integrity; do not execute macros or embedded content.

## Duplicate strategy
Safe default: skip duplicates. Also offer update matching records and import as new. Prefer stable external ID; otherwise use platform URL plus brand/platform. Similar titles alone must not trigger merge.

## JSON backup/restore
Full versioned JSON with schemaVersion, appVersion, exportedAt, record counts and checksum. Include workspace settings, brands, posts, creators, campaigns, tags and metric snapshots. Asset binaries may be separate; clearly list excluded asset references.
Restore validates file/schema/checksum, previews counts and conflicts, creates pre-restore backup, requires confirmation, restores transactionally or in staged batches, verifies counts and supports rollback. Never imply cloud backup.

## PDF
Sections: cover/period, executive summary, KPI snapshot, platform performance, top content, creator performance, publishing overview, learnings, next actions, appendix with definitions/sources/freshness/limitations.
Controls: date range, brand/workspace, platforms, sections, demo watermark, preview.
Acceptance: A4 landscape for data-heavy pages; headers/footers/page numbers; no clipped charts/tables; light print background; timezone consistency; generated and data-updated timestamps; unknown metrics visible as unavailable; test Chrome/Edge.

## Implementation choices
CSV: native parser or Papa Parse. XLSX: assess SheetJS/ExcelJS licensing and bundle impact. PDF: browser print CSS baseline; consider server-side rendering in V2 only if consistent layout requires it.

## Acceptance
Filtered/all export; row-level import errors; explicit duplicate policy; large-file responsiveness; null/date round-trip; recoverable restore; checksum verification; readable PDF with provenance and freshness.
