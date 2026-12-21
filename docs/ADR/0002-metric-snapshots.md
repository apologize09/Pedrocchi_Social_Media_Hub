# ADR 0002: Separate content records from metric snapshots

- Status: Accepted
- Date: 2026-11-11

## Context
Social metrics change over time. Overwriting a single set of counters loses history and prevents trend or growth analysis.

## Decision
Store content metadata in Post and performance measurements in MetricSnapshot. Each snapshot records metric key, value, capture time, period, platform, and source.

## Consequences
- Historical analysis becomes possible.
- Queries must explicitly select latest snapshot or a reporting snapshot window.
- Imports need duplicate detection based on post, metric, and capture time.
