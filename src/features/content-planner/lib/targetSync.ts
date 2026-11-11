import type { MetricKey } from '@/domain/enums'

export type PlatformTargetDraft = {
  metricKey: MetricKey
  /** Target goal value for this metric. */
  metricValue: number
  /**
   * Manually entered actual / completed value.
   * `null` means unset (do not write a snapshot on save).
   */
  actualValue: number | null
}

export function syncPrimaryTarget(targets: PlatformTargetDraft[]): {
  targetMetricKey?: MetricKey
  targetMetricValue?: number
  targetMetrics?: Array<{ metricKey: MetricKey; metricValue: number }>
} {
  if (targets.length === 0) {
    return {
      targetMetricKey: undefined,
      targetMetricValue: undefined,
      targetMetrics: undefined,
    }
  }
  const cleaned = targets.map(({ metricKey, metricValue }) => ({ metricKey, metricValue }))
  return {
    targetMetricKey: cleaned[0]!.metricKey,
    targetMetricValue: cleaned[0]!.metricValue,
    targetMetrics: cleaned,
  }
}
