import type { MetricKey } from '@/domain/enums'

export type PlatformTargetDraft = {
  metricKey: MetricKey
  metricValue: number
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
  return {
    targetMetricKey: targets[0].metricKey,
    targetMetricValue: targets[0].metricValue,
    targetMetrics: targets,
  }
}
