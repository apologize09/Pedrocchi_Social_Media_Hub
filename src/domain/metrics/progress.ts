import type { Post } from '@/domain/entities'
import type { MetricKey } from '@/domain/enums'

export type ProgressResult =
  | { kind: 'no_target' }
  | { kind: 'no_data' }
  | { kind: 'progress'; percent: number; displayPercent: number; cappedPercent: number }

export type PostTarget = { metricKey: MetricKey; metricValue: number }

/** Prefer targetMetrics[]; fall back to legacy primary target fields. */
export function targetsOfPost(post: Pick<Post, 'targetMetricKey' | 'targetMetricValue' | 'targetMetrics'>): PostTarget[] {
  if (post.targetMetrics && post.targetMetrics.length > 0) {
    return post.targetMetrics.filter((item) => item.metricValue > 0)
  }
  if (
    post.targetMetricKey !== undefined &&
    post.targetMetricValue !== undefined &&
    post.targetMetricValue > 0
  ) {
    return [{ metricKey: post.targetMetricKey, metricValue: post.targetMetricValue }]
  }
  return []
}

export function calculateTargetProgress(
  targetMetricKey: MetricKey | undefined,
  targetMetricValue: number | undefined,
  actualValue: number | null | undefined,
): ProgressResult {
  if (targetMetricKey === undefined || targetMetricValue === undefined || targetMetricValue === 0) {
    return { kind: 'no_target' }
  }
  if (actualValue === null || actualValue === undefined) {
    return { kind: 'no_data' }
  }

  const percent = (actualValue / targetMetricValue) * 100
  return {
    kind: 'progress',
    percent,
    displayPercent: percent,
    cappedPercent: Math.min(100, Math.max(0, percent)),
  }
}

export function latestMetricValue(
  snapshots: Array<{ metricKey: MetricKey; metricValue: number; capturedAt: string }>,
  metricKey: MetricKey | undefined,
): number | null {
  if (!metricKey) return null
  const matched = snapshots
    .filter((snapshot) => snapshot.metricKey === metricKey)
    .sort((a, b) => b.capturedAt.localeCompare(a.capturedAt))
  return matched[0]?.metricValue ?? null
}
