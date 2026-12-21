# Open Business Questions

These items are not to be guessed by Cursor. Use provisional configurable defaults until the product owner confirms them.

| ID | Question | Why it matters | Safe interim approach |
|---|---|---|---|
| OQ-01 | What are Pedrocchi's official logo, colors, and fonts? | Brand consistency | Use documented provisional tokens |
| OQ-02 | What is the reporting timezone? | Date grouping and schedules | Allow Settings selection; label default |
| OQ-03 | Does the week start Monday or Sunday? | Weekly reporting | Default Monday, configurable |
| OQ-04 | Is the primary target Views, Reach, or Impressions? | Progress and goals | Store metric key with each target |
| OQ-05 | Which KPIs matter per platform? | Dashboard relevance | Show core metrics with platform-specific availability |
| OQ-06 | Who counts as a Creator? | Ownership and ranking | Support role label and optional contact |
| OQ-07 | Are metrics entered manually or imported from existing reports? | Import templates | Generic field mapping |
| OQ-08 | Are paid media metrics required? | Spend, CPM, CPC, ROAS model | Exclude from V1 core; keep extensibility |
| OQ-09 | Are reports internal or client-facing? | Design and disclosure | Internal-first, brandable later |
| OQ-10 | Will multiple brands share the workspace? | Data partitioning and permissions | Include workspaceId/brandId from day one |

When an answer is confirmed:
1. Update this document.
2. Update affected product/data/architecture docs.
3. Add an ADR if it changes an architecture decision.
4. Update tests and acceptance criteria.
