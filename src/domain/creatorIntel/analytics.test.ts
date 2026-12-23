import { describe, expect, it } from 'vitest'

import {
  compareNullableMetricDesc,
  latestNonNullContentMetrics,
  sumKnownContentMetrics,
} from '@/domain/creatorIntel/analytics'

describe('creator intel analytics', () => {
  it('keeps the latest non-null metric and does not treat missing values as zero', () => {
    const latest = latestNonNullContentMetrics([
      {
        capturedAt: '2026-12-23T02:00:00.000Z',
        captureBucket: '2026-12-23T02',
        views: null,
        reach: null,
        impressions: null,
        likes: '3',
        comments: null,
        shares: null,
        saves: null,
      },
      {
        capturedAt: '2026-12-23T01:00:00.000Z',
        captureBucket: '2026-12-23T01',
        views: '10',
        reach: null,
        impressions: null,
        likes: '1',
        comments: null,
        shares: null,
        saves: null,
      },
    ])

    expect(latest.views).toBe('10')
    expect(latest.likes).toBe('3')
    expect(latest.reach).toBeNull()
    expect(latest.comments).toBeNull()
  })

  it('sums only known values and reports missing coverage', () => {
    const { totals, coverage } = sumKnownContentMetrics([
      {
        views: '10',
        reach: null,
        impressions: null,
        likes: '2',
        comments: null,
        shares: null,
        saves: null,
      },
      {
        views: null,
        reach: null,
        impressions: null,
        likes: '4',
        comments: null,
        shares: null,
        saves: null,
      },
    ])

    expect(totals.views).toBe('10')
    expect(totals.likes).toBe('6')
    expect(totals.reach).toBeNull()
    expect(coverage.views).toEqual({ knownCount: 1, missingCount: 1 })
    expect(coverage.reach).toEqual({ knownCount: 0, missingCount: 2 })
  })

  it('ranks missing views after known views', () => {
    expect(compareNullableMetricDesc('8', '3')).toBeLessThan(0)
    expect(compareNullableMetricDesc(null, '3')).toBeGreaterThan(0)
  })
})
