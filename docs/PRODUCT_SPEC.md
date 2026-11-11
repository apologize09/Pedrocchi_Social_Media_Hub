# Product Specification — Pedrocchi Social Media Hub

## 1. Product overview

Pedrocchi Social Media Hub is a centralized content planning and performance review workspace for YouTube, Instagram, Facebook, and TikTok. It replaces fragmented spreadsheets and manual reporting with a consistent operational data model.

### Product outcomes
- One source of truth for planned and published social content.
- Reliable schedule visibility and status tracking.
- Consistent collection of platform metrics without erasing platform-specific definitions.
- Weekly/monthly performance review.
- Reusable reporting and evidence-based recommendations.

## 2. Personas

| Persona | Main jobs | V1 needs |
|---|---|---|
| Social Media Manager | Plan, assign, schedule, track | Planner, filters, weekly view |
| Creator / Producer | Maintain copy, assets, progress | Content detail, creator assignment |
| Marketing Lead | Review performance and next actions | Overview, Analytics, reports |
| Agency collaborator | Support one or more brands | Future multi-brand and permissions |

## 3. Information architecture

Primary navigation:
- Overview
- Content Planner
- Analytics
- Creators
- Reports
- Settings

Global shell:
- Workspace/brand context (V1 fixed to local Pedrocchi workspace).
- Global date range.
- Search.
- Import and export actions where relevant.
- Local workspace indicator and backup reminder.

## 4. Core user journeys

### Journey A — Plan a post
1. Open Content Planner.
2. Select Add Content.
3. Enter title, platform, content type, planned date, creator, campaign, target metric.
4. Save as Draft or Planned.
5. Add caption, hashtags, asset links, and notes.
6. Change status as work progresses.

### Journey B — Mark content as published
1. Open the post.
2. Change status to Published.
3. Enter actual published time and post URL if available.
4. Add or import metric snapshots.
5. Verify that the record appears in published performance views.

### Journey C — Import performance data
1. Choose Import.
2. Upload CSV/XLSX.
3. Select sheet and map columns.
4. Preview normalized records.
5. Review validation errors and duplicate matches.
6. Choose create/update/skip behavior.
7. Confirm import.
8. Review import summary and download rejected rows if needed.

### Journey D — Weekly review
1. Set date range to last week.
2. Review published count and platform KPIs.
3. Compare platform/content type performance.
4. Review creator ranking with minimum sample size.
5. Generate insight summary.
6. Preview and export PDF.

## 5. Content Planner requirements

### Required fields
- Title
- Platform
- Content type
- Status

### Optional fields
- Campaign
- Creator
- Scheduled date/time
- Actual published date/time
- Caption/copy
- Hashtags
- Asset links
- Post URL
- Target metric key/value
- Notes

### Table capabilities
- Inline edit for text, numeric, date, enum, and tag cells.
- Enter saves; Escape cancels; Tab moves to next editable cell where feasible.
- Explicit Saving/Saved/Error feedback.
- Search across title, caption, campaign, creator, and tags.
- Multi-filter and multi-sort.
- Column show/hide, reorder, resize, and pin title column.
- Row selection, bulk status/creator/campaign/tag updates.
- Bulk delete with confirmation.
- Duplicate post with a new ID and cleared published metrics/link.
- Soft delete with undo.
- Saved views: All Content, This Week, Needs Attention, Published.

### Status lifecycle
- Draft
- Planned
- Scheduled
- Published
- Failed
- Archived

Do not force a strict linear state machine in V1; allow corrections with clear audit timestamps. `Published` records should normally have `publishedAt`, but missing URL may be allowed with a warning.

### Weekly view
- Default week starts Monday; make configurable.
- Planned posts grouped by `scheduledAt`.
- Published performance grouped by `publishedAt`.
- Weekly summaries state which date field was used.
- Include planned count, published count, views, reach, engagements, and weighted engagement rate where valid.

### Target progress
- `progress = actual / target * 100`.
- Target and actual must share the same metric key.
- If target is null or zero, display `No target`.
- If actual is null, display `No data`.
- Visual bar caps at 100%; text may show actual percentage above 100%.

## 6. Dashboard requirements

### Overview KPI cards
- Published Posts
- Total Views
- Total Reach
- Engagements
- Weighted Engagement Rate
- Target Achievement

Each card includes selected period, previous-period comparison when valid, and metric definition tooltip. Missing data displays an em dash or a specific no-data label.

### Overview sections
- Performance Over Time
- Platform Breakdown
- Content Type Performance
- Top Performing Posts
- Upcoming Schedule (next seven days)
- Needs Attention

### Analytics dimensions
- Date range
- Platform
- Creator
- Campaign
- Content type
- Metric

### Analytics visualizations
- Time trend (daily/weekly/monthly)
- Platform comparison
- Engagement breakdown
- Content type comparison
- Posting frequency
- Creator ranking
- Campaign performance

Charts must label units and time ranges, support tooltips, and handle empty data. Do not plot metrics with incompatible units on a shared axis.

## 7. Creator management

Creator fields:
- Name
- Optional email
- Optional avatar URL
- Role label (internal, agency, freelancer, etc.)
- Platform handles
- Notes

Ranking fields:
- Published posts
- Views
- Reach
- Engagements
- Weighted engagement rate
- Average views per post
- Target achievement
- Last published date

Allow ranking by metric and filtering by platform. Provide a minimum post count filter for rate-based rankings. Unassigned content must remain visible as Unassigned.

## 8. Reports

Report types:
- Weekly performance
- Monthly performance
- Custom date range

Sections:
1. Cover and report period
2. Executive summary
3. KPI snapshot
4. Platform performance
5. Content performance
6. Creator performance
7. Publishing overview
8. Key learnings
9. Next-period actions
10. Metric definitions and data limitations

PDF must include generated timestamp and selected filters. Prefer A4 landscape for data pages. Preview before export.

## 9. Settings

V1 settings:
- Workspace display name
- Brand display name
- Timezone
- Week start day
- Default date range
- Metric/engagement formula explanation
- Default table columns and density
- Demo data load/clear
- JSON backup/restore
- Data reset with strong confirmation

## 10. Non-functional requirements

- Desktop-first, responsive down to tablet/mobile.
- No server required for core V1 use.
- Data survives reload and browser restart.
- 1,000 post records remain usable in planner.
- 5,000-row imports should not freeze the UI; batch or offload parsing as needed.
- All critical calculations have unit tests.
- Keyboard access and visible focus.
- User-provided text is rendered as text, never executed as HTML.
- External URLs are validated and opened safely.

## 11. V1 acceptance summary

The detailed testable release checklist is in `QA_ACCEPTANCE.md`. All P0 flows must pass before V1 release.
