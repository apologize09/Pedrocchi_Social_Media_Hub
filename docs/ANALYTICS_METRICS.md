# Analytics and Metric Definitions

## 1. Purpose

This document defines safe, explainable calculations. Platform metric definitions can differ and evolve; preserve source semantics and do not imply exact comparability where it does not exist.

## 2. Metric glossary

| Metric | Meaning | Aggregation caution |
|---|---|---|
| Views | Platform-reported plays/views | Definitions and thresholds may differ |
| Reach | Unique accounts/users reached as defined by platform | Cross-platform sum is not unique people |
| Impressions | Times content was displayed | Not equivalent to reach or views |
| Likes | Likes/reactions | Platform-specific reaction models may differ |
| Comments | Comments/replies | Moderation/deletion can affect counts |
| Shares | Shares/reposts | Platform semantics differ |
| Saves | Saves/bookmarks | Not available on every platform |
| Clicks | Link/profile/action clicks | Define click type and source |
| Followers Gained | New followers attributed to a period | Attribution windows may differ |

## 3. Null semantics

- `null` means not supplied, not available, or not applicable.
- `0` means a measured value of zero.
- Do not replace null with zero for averages, rates, or coverage.
- Every KPI should show data coverage where incomplete data could mislead.

## 4. Recommended formulas

```ts
engagements =
  likes + comments + shares + saves
```

Only compute when the selected policy for required component coverage is met. In V1, provide a coverage indicator and document whether missing components are excluded or treated as zero. Recommended default: sum known components but mark the result partial if any component is missing.

```ts
engagementRateByReach =
  reach > 0 ? engagements / reach * 100 : null

engagementRateByViews =
  views > 0 ? engagements / views * 100 : null

targetAchievement =
  target > 0 && actual != null ? actual / target * 100 : null

averageViewsPerPost =
  publishedPostCount > 0 ? totalViews / publishedPostCount : null
```

For a group engagement rate, use a weighted ratio:

```ts
weightedEngagementRate =
  sum(engagements for eligible posts) /
  sum(denominator metric for eligible posts) * 100
```

Do not average individual post rates unless explicitly labeled as an unweighted average.

## 5. Cross-platform aggregation

- Show platform-specific Views, Reach, and Impressions separately.
- If a combined total is shown, label it as a sum of platform-reported values.
- State that it is not a deduplicated unique audience.
- Do not compare unlike metrics on a common axis.
- Prefer small multiples or separate panels for incompatible definitions.

## 6. Time rules

- Store timestamps in ISO 8601.
- Persist server timestamps in UTC when a backend exists.
- Display and group by configured workspace timezone.
- Use actual `publishedAt` for published performance.
- Use `scheduledAt` for planned workload.
- Date range filters should define inclusive/exclusive boundaries explicitly and test daylight-saving transitions.

## 7. Comparison rules

- Compare equivalent duration periods.
- If prior period is zero or missing, show N/A rather than Infinity.
- Explain whether comparison uses calendar periods or rolling windows.
- Filter out deleted and unpublished records from published performance rankings.
- Allow platform filters and minimum sample size for creator rate rankings.

## 8. Data coverage

Recommended coverage indicators:
- Percentage of published posts with views.
- Percentage with reach.
- Percentage with impressions.
- Percentage with engagement component coverage.
- Percentage with a metric snapshot in selected period.

Coverage should be calculated using eligible published posts as denominator and shown alongside totals/rates.
