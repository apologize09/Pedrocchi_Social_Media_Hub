# V3.0 — AI Operations Analysis

## Objective
Convert verified social performance data into explainable recommendations, not unsupported claims or autonomous publishing decisions.

## Inputs
Brand and period; normalized metric snapshots with provenance; content topic/format/campaign/creator/CTA/time; comparison period; data completeness/freshness; business objectives entered by authorized users.

## Output
Each insight: claim, evidence record references, platform, metric values, period, sample size, confidence (high/medium/low), caveat and testable recommendation. Include executive summary, what worked, underperformed, platform/creator insights, experiments and data limitations.

## Categories
Publishing cadence; content format/topic; platform-specific engagement/reach; creator contribution; outliers; period movement; data coverage; experiment suggestions.

## Guardrails
No fabricated values or sources; correlation is not causation; do not compare incompatible metrics; no best-time claims from tiny samples; distinguish lifetime from period metrics; show sample size, freshness and caveats; never auto-edit calendar or publish. Human approval required.

## Evaluation
Benchmark fixtures; verify numeric claims against snapshots; internal record references; test hallucinations, unsupported causality and missing caveats; log model/prompt versions and input snapshot IDs; collect user feedback.
