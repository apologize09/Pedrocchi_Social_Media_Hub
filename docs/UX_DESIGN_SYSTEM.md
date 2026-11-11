# UX and Visual Design System

## 1. Visual direction

Premium European SaaS, editorial minimalism, restrained data visualization.

Desired qualities:
- Calm, precise, trustworthy.
- Information-dense but not crowded.
- Neutral surfaces and subtle borders.
- Strong hierarchy and consistent spacing.
- English-first interface with localization readiness.

Avoid:
- Neon accents and excessive gradients.
- Glassmorphism as the default.
- Oversized KPI cards.
- Heavy shadows and excessive rounded containers.
- Decorative UI that competes with operational data.

## 2. Provisional color tokens

These are placeholders, not confirmed Pedrocchi brand guidelines.

| Token | Value | Use |
|---|---|---|
| background | #F7F7F4 | App background |
| surface | #FFFFFF | Cards/table |
| surface-muted | #F0F1EC | Secondary surface |
| text-primary | #20251F | Primary text |
| text-secondary | #737A70 | Secondary text |
| border | #E5E7E0 | Borders |
| brand-primary | #244B3B | Forest green accent |
| brand-accent | #B58A52 | Warm brass accent |
| success | #3F8060 | Success |
| warning | #C18A3A | Warning |
| danger | #B85B52 | Error |

Implement as CSS variables so the approved brand identity can replace them centrally.

## 3. Typography

- UI font: Inter, Geist Sans, or system sans.
- Optional display font: DM Sans or Manrope.
- Body: 14–15px.
- Dense table: 13–14px.
- Numeric values use tabular numerals.
- Avoid excessive font weights and giant headings.

## 4. Layout

Desktop:
- Fixed/collapsible sidebar.
- Topbar with workspace, date range, search, actions.
- Main content with clear page header.
- Dashboard cards and charts use consistent grid spacing.
- Content Planner prioritizes usable table width.

Tablet:
- Collapsible navigation.
- Two-column dashboard where possible.
- Horizontal table scroll.

Mobile:
- Prioritize overview, filters, and record detail.
- Table may use horizontal scrolling or card/detail mode.
- Do not hide critical actions exclusively behind hover.

## 5. Interaction

- Clear primary action per page.
- Inline edit has keyboard and pointer affordances.
- Show Saving/Saved/Error.
- Confirm destructive bulk actions.
- Provide undo for soft delete.
- Empty states explain next action.
- Loading states should preserve layout.
- Filters should be easy to clear and inspect.

## 6. Accessibility

- Semantic headings and buttons.
- Visible keyboard focus.
- Labels for all form controls.
- Color is not the only status indicator.
- Dialog focus management and Escape handling.
- Charts have text summaries or data tables.
- Respect reduced motion.
