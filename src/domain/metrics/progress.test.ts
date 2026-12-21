import { describe, expect, it } from 'vitest'

import { calculateTargetProgress, latestMetricValue } from '@/domain/metrics/progress'

describe('calculateTargetProgress', () => {
  it('returns no_target when target missing or zero', () => {
    expect(calculateTargetProgress(undefined, undefined, 10)).toEqual({ kind: 'no_target' })
    expect(calculateTargetProgress('views', 0, 10)).toEqual({ kind: 'no_target' })
  })

  it('returns no_data when actual is null', () => {
    expect(calculateTargetProgress('views', 100, null)).toEqual({ kind: 'no_data' })
  })

  it('computes percent and caps visual bar at 100', () => {
    const result = calculateTargetProgress('views', 100, 150)
    expect(result).toEqual({
      kind: 'progress',
      percent: 150,
      displayPercent: 150,
      cappedPercent: 100,
    })
  })
})

describe('latestMetricValue', () => {
  it('picks the newest snapshot for the metric key', () => {
    const value = latestMetricValue(
      [
        { metricKey: 'views', metricValue: 10, capturedAt: '2026-01-01T00:00:00.000Z' },
        { metricKey: 'views', metricValue: 40, capturedAt: '2026-01-03T00:00:00.000Z' },
        { metricKey: 'reach', metricValue: 99, capturedAt: '2026-01-04T00:00:00.000Z' },
      ],
      'views',
    )
    expect(value).toBe(40)
  })
})
