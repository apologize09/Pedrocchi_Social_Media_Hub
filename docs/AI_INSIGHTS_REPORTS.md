# AI Insights and Reporting Specification

## 1. V1 approach

V1 implements deterministic local rule-based insights behind an `InsightProvider` interface. A future server-side model provider may be added. No model API key may be shipped to browser code.

## 2. Insight input

- Selected period and comparison period.
- Platform-level metrics and data coverage.
- Content type aggregates.
- Creator aggregates.
- Top and bottom performing posts.
- Publishing plan completion.
- Sample sizes and missing-data summary.

## 3. Insight output contract

```ts
interface Insight {
  id: string;
  category:
    | "executive_summary"
    | "what_worked"
    | "underperformed"
    | "platform"
    | "creator"
    | "recommendation"
    | "experiment"
    | "data_limitation";
  title: string;
  claim: string;
  evidence: Array<{
    label: string;
    value: string | number;
    metricKey?: string;
    period?: string;
    sourcePostIds?: string[];
  }>;
  confidence: "high" | "medium" | "low";
  sampleSize: number;
  period: { start: string; end: string };
  caveat?: string;
}
```

## 4. Insight rules

Possible V1 rules:
- Publishing count below plan → publishing cadence warning.
- Post exceeds platform-period median by a configured threshold → high-performing candidate.
- Engagement rate below median with sufficient sample → review content/CTA.
- Target achievement below configured threshold → target risk.
- Low metric coverage → data-quality warning.

Thresholds should be configurable and visible. Do not hardcode claims as universal truths.

## 5. AI safety and quality

Every insight must:
- cite actual values from the selected dataset;
- state period and sample size;
- disclose low data coverage;
- distinguish observation from recommendation;
- avoid causal claims from correlation;
- avoid best-time claims with inadequate sample;
- never invent metrics or posts.

Recommendations are drafts. User confirmation is required before changing content records.

## 6. Report structure

1. Cover: brand, report name, date range, generated timestamp.
2. Executive Summary.
3. KPI Snapshot.
4. Platform Performance.
5. Content Type and Top Posts.
6. Creator Performance.
7. Publishing Plan Completion.
8. Key Learnings.
9. Next Period Actions.
10. Appendix: definitions, filters, source/coverage limitations.

## 7. PDF requirements

- A4 landscape for data pages.
- Print-safe light background.
- Header/footer, page numbers, report period.
- Tables and charts must not be clipped.
- Preview before export.
- Include data freshness and generated timestamp.
- Export must match the current report filters.
- Provide a text/table alternative for chart values where possible.
