import { describe, expect, it } from 'vitest'

import type { MetricSnapshot, Post } from '@/domain/entities'
import {
  computeCoverage,
  computeMetricTotals,
  groupByPlatform,
  indexSnapshotsByPost,
  rankCreators,
  resolveDateRange,
  topPostsByMetric,
} from '@/domain/metrics/aggregate'
import { generateLocalRuleInsights } from '@/domain/insights/localRuleInsights'

function post(partial: Partial<Post> & Pick<Post, 'id' | 'title' | 'platform'>): Post {
  return {
    workspaceId: 'ws',
    brandId: 'brand',
    contentType: 'reel',
    status: 'published',
    hashtags: [],
    assetIds: [],
    assetLinks: [],
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
    publishedAt: '2026-11-10T12:00:00.000Z',
    ...partial,
  }
}

function snap(
  postId: string,
  metricKey: MetricSnapshot['metricKey'],
  metricValue: number,
): MetricSnapshot {
  return {
    id: `${postId}-${metricKey}`,
    workspaceId: 'ws',
    brandId: 'brand',
    postId,
    platform: 'instagram',
    metricKey,
    metricValue,
    capturedAt: '2026-11-10T13:00:00.000Z',
    source: 'manual',
    createdAt: '2026-11-10T13:00:00.000Z',
  }
}

describe('generateLocalRuleInsights', () => {
  it('emits coverage, target, and high-performer insights from real values only', () => {
    const posts = [
      post({
        id: 'a',
        title: 'A',
        platform: 'instagram',
        targetMetricKey: 'views',
        targetMetricValue: 20000,
      }),
      post({
        id: 'b',
        title: 'B',
        platform: 'instagram',
        targetMetricKey: 'views',
        targetMetricValue: 20000,
      }),
      post({
        id: 'c',
        title: 'C',
        platform: 'instagram',
        targetMetricKey: 'views',
        targetMetricValue: 20000,
      }),
      post({ id: 'd', title: 'D', platform: 'instagram' }),
    ]
    const snapshots = [
      snap('a', 'views', 5000),
      snap('a', 'reach', 2000),
      snap('a', 'engagements', 100),
      snap('b', 'views', 400),
      snap('b', 'reach', 800),
      snap('b', 'engagements', 10),
      snap('c', 'views', 450),
      // d missing views → coverage gap
      // targets 60k vs actuals 5850 → ~9.8% achievement (below 90% threshold)
    ]
    const byPost = indexSnapshotsByPost(snapshots)
    const range = resolveDateRange('last7', undefined, undefined, new Date('2026-11-11T00:00:00.000Z'))
    const totals = computeMetricTotals(posts, [], byPost)
    const coverage = computeCoverage(posts, byPost, range)
    const insights = generateLocalRuleInsights({
      range,
      totals,
      coverage,
      platformRows: groupByPlatform(posts, byPost),
      contentTypeRows: [],
      creatorRanks: rankCreators(posts, byPost, [], {
        unassignedLabel: 'Unassigned',
        minPublishedCount: 1,
        sortBy: 'views',
      }),
      topPosts: topPostsByMetric(posts, byPost, 'views', 5),
      publishedPosts: posts,
      plannedPosts: [],
      snapshotsByPost: byPost,
      thresholds: {
        minSampleSize: 3,
        coverageMinPct: 90,
        targetAchievementMin: 90,
        highPerformerMultiplier: 1.5,
      },
      labels: { period: 'last7' },
    })

    expect(insights.some((item) => item.id === 'executive-summary')).toBe(true)
    expect(insights.some((item) => item.id === 'data-coverage')).toBe(true)
    expect(insights.some((item) => item.id === 'target-risk')).toBe(true)
    const high = insights.find((item) => item.id === 'what-worked-high-views')
    expect(high?.evidence.some((ev) => ev.label === 'A' && ev.value === 5000)).toBe(true)
    // Never invents a post id that was not in input
    for (const insight of insights) {
      for (const evidence of insight.evidence) {
        for (const id of evidence.sourcePostIds ?? []) {
          expect(posts.some((item) => item.id === id)).toBe(true)
        }
      }
    }
  })
})
