import { describe, expect, it } from 'vitest'

import type { MetricSnapshot, Post } from '@/domain/entities'
import {
  buildTrendSeries,
  comparePeriods,
  computeCoverage,
  computeMetricTotals,
  filterPosts,
  groupByPlatform,
  indexSnapshotsByPost,
  previousEquivalentRange,
  rankCreators,
  resolveDateRange,
  resolveEngagements,
  topPostsByMetric,
} from '@/domain/metrics/aggregate'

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
  capturedAt = '2026-11-10T13:00:00.000Z',
): MetricSnapshot {
  return {
    id: `${postId}-${metricKey}`,
    workspaceId: 'ws',
    brandId: 'brand',
    postId,
    platform: 'instagram',
    metricKey,
    metricValue,
    capturedAt,
    source: 'manual',
    createdAt: capturedAt,
  }
}

describe('analytics aggregate helpers', () => {
  it('keeps null metrics distinct from zero and builds weighted rates', () => {
    const posts = [
      post({ id: 'a', title: 'A', platform: 'instagram' }),
      post({ id: 'b', title: 'B', platform: 'tiktok' }),
    ]
    const snapshots = [
      snap('a', 'views', 100),
      snap('a', 'reach', 50),
      snap('a', 'likes', 10),
      snap('a', 'comments', 2),
      // post b has views=0 measured, but no reach
      snap('b', 'views', 0),
    ]
    const byPost = indexSnapshotsByPost(snapshots)
    const totals = computeMetricTotals(posts, [], byPost)

    expect(totals.views).toBe(100)
    expect(totals.reach).toBe(50)
    expect(totals.impressions).toBeNull()
    expect(totals.engagements).toBe(12)
    expect(totals.engagementsPartial).toBe(true)
    expect(totals.weightedEngagementRateByReach).toBeCloseTo(24)
    expect(totals.averageViewsPerPost).toBe(50)
  })

  it('prefers stored engagements and marks component sum as partial', () => {
    expect(resolveEngagements([snap('a', 'engagements', 42)]).value).toBe(42)
    expect(resolveEngagements([snap('a', 'engagements', 42)]).partial).toBe(false)

    const partial = resolveEngagements([snap('a', 'likes', 3), snap('a', 'comments', 1)])
    expect(partial.value).toBe(4)
    expect(partial.partial).toBe(true)
  })

  it('respects inclusive date boundaries and previous equivalent ranges', () => {
    const reference = new Date('2026-11-10T15:00:00.000Z')
    const range = resolveDateRange('last7', undefined, undefined, reference, 1)
    expect(range.start.toISOString().slice(0, 10)).toBe('2026-11-04')
    expect(range.end.toISOString().slice(0, 10)).toBe('2026-11-10')

    const previous = previousEquivalentRange(range)
    expect(previous.end.getTime()).toBeLessThan(range.start.getTime())

    const posts = [
      post({
        id: 'in',
        title: 'In',
        platform: 'youtube',
        publishedAt: '2026-11-04T00:00:00.000Z',
      }),
      post({
        id: 'out',
        title: 'Out',
        platform: 'youtube',
        publishedAt: '2026-11-03T23:00:00.000Z',
      }),
    ]
    const filtered = filterPosts(
      posts,
      { platform: 'all', contentType: 'all', creatorId: 'all', campaignId: 'all' },
      { publishedOnly: true, publishedInRange: range },
    )
    expect(filtered.map((item) => item.id)).toEqual(['in'])
  })

  it('resolves last-7 ranges on the workspace calendar day', () => {
    const reference = new Date('2026-12-21T16:30:00.000Z')
    const utcRange = resolveDateRange('last7', undefined, undefined, reference, 1, 'UTC')
    expect(utcRange.start.toISOString()).toBe('2026-12-15T00:00:00.000Z')
    expect(utcRange.end.toISOString()).toBe('2026-12-21T23:59:59.999Z')

    const shanghaiRange = resolveDateRange(
      'last7',
      undefined,
      undefined,
      reference,
      1,
      'Asia/Shanghai',
    )
    expect(shanghaiRange.start.toISOString()).toBe('2026-12-15T16:00:00.000Z')
    expect(shanghaiRange.end.toISOString()).toBe('2026-12-22T15:59:59.999Z')
  })

  it('compares periods without inventing infinity for zero baselines', () => {
    expect(comparePeriods(10, 0)).toEqual({
      current: 10,
      previous: 0,
      delta: 10,
      deltaPercent: null,
    })
    expect(comparePeriods(null, 5).deltaPercent).toBeNull()
    expect(comparePeriods(20, 10).deltaPercent).toBe(100)
  })

  it('groups platform breakdown and coverage using published posts only', () => {
    const posts = [
      post({ id: 'ig', title: 'IG', platform: 'instagram' }),
      post({ id: 'yt', title: 'YT', platform: 'youtube' }),
      post({
        id: 'draft',
        title: 'Draft',
        platform: 'tiktok',
        status: 'draft',
        publishedAt: undefined,
      }),
    ]
    const snapshots = [snap('ig', 'views', 10), snap('yt', 'reach', 5)]
    const byPost = indexSnapshotsByPost(snapshots)
    const published = posts.filter((item) => item.status === 'published')
    const groups = groupByPlatform(published, byPost)
    expect(groups).toHaveLength(2)

    const range = resolveDateRange('last30', undefined, undefined, new Date('2026-11-10T00:00:00.000Z'))
    const coverage = computeCoverage(published, byPost, range)
    expect(coverage.eligiblePublished).toBe(2)
    expect(coverage.withViews).toBe(1)
    expect(coverage.withReach).toBe(1)
    expect(coverage.pctViews).toBe(50)
  })

  it('ranks creators with minimum sample size and supports top posts', () => {
    const posts = [
      post({ id: '1', title: 'One', platform: 'instagram', creatorId: 'c1' }),
      post({ id: '2', title: 'Two', platform: 'instagram', creatorId: 'c1' }),
      post({ id: '3', title: 'Three', platform: 'instagram', creatorId: 'c2' }),
    ]
    const snapshots = [
      snap('1', 'views', 100),
      snap('1', 'reach', 50),
      snap('1', 'engagements', 10),
      snap('2', 'views', 200),
      snap('2', 'reach', 100),
      snap('2', 'engagements', 20),
      snap('3', 'views', 500),
      snap('3', 'reach', 100),
      snap('3', 'engagements', 5),
    ]
    const byPost = indexSnapshotsByPost(snapshots)
    const ranks = rankCreators(
      posts,
      byPost,
      [
        {
          id: 'c1',
          workspaceId: 'ws',
          brandId: 'brand',
          name: 'Ada',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
        {
          id: 'c2',
          workspaceId: 'ws',
          brandId: 'brand',
          name: 'Ben',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      {
        unassignedLabel: 'Unassigned',
        minPublishedCount: 2,
        sortBy: 'weightedEngagementRateByReach',
      },
    )
    expect(ranks).toHaveLength(1)
    expect(ranks[0]?.creatorName).toBe('Ada')

    const top = topPostsByMetric(posts, byPost, 'views', 2)
    expect(top[0]?.title).toBe('Three')
    expect(top[0]?.metricValue).toBe(500)
  })

  it('collapses content groups for top content, targets, and content counts', () => {
    const posts = [
      post({
        id: 'ig',
        title: 'Launch',
        platform: 'instagram',
        contentGroupId: 'g1',
        targetMetrics: [
          { metricKey: 'views', metricValue: 1000 },
          { metricKey: 'reach', metricValue: 800 },
        ],
      }),
      post({
        id: 'yt',
        title: 'Launch',
        platform: 'youtube',
        contentGroupId: 'g1',
        targetMetricKey: 'views',
        targetMetricValue: 2000,
      }),
      post({
        id: 'solo',
        title: 'Solo',
        platform: 'tiktok',
        targetMetricKey: 'views',
        targetMetricValue: 500,
      }),
    ]
    const snapshots = [
      snap('ig', 'views', 1200),
      snap('ig', 'reach', 700),
      snap('yt', 'views', 3000),
      snap('solo', 'views', 400),
    ]
    const byPost = indexSnapshotsByPost(snapshots)
    const totals = computeMetricTotals(posts, [], byPost)
    expect(totals.publishedCount).toBe(3)
    expect(totals.contentCount).toBe(2)
    expect(totals.averageViewsPerContent).toBeCloseTo((1200 + 3000 + 400) / 2)
    // ig views+reach targets + yt views target + solo views target with actuals
    expect(totals.targetAchievement).toBeCloseTo(((1200 + 700 + 3000 + 400) / (1000 + 800 + 2000 + 500)) * 100)

    const top = topPostsByMetric(posts, byPost, 'views', 5)
    expect(top).toHaveLength(2)
    expect(top[0]?.title).toBe('Launch')
    expect(top[0]?.platforms).toEqual(['youtube', 'instagram'])
    expect(top[0]?.metricValue).toBe(4200)
  })

  it('builds daily trend buckets inside the selected range', () => {
    const reference = new Date('2026-11-10T12:00:00.000Z')
    const range = resolveDateRange('last7', undefined, undefined, reference)
    const posts = [
      post({ id: 'a', title: 'A', platform: 'instagram', publishedAt: '2026-11-08T10:00:00.000Z' }),
      post({ id: 'b', title: 'B', platform: 'instagram', publishedAt: '2026-11-08T18:00:00.000Z' }),
    ]
    const byPost = indexSnapshotsByPost([
      snap('a', 'views', 10, '2026-11-08T20:00:00.000Z'),
      snap('b', 'views', 5, '2026-11-08T21:00:00.000Z'),
    ])
    const trend = buildTrendSeries(posts, byPost, range, 'day', 1)
    expect(trend.length).toBe(7)
    const day = trend.find((point) => point.key === '2026-11-08')
    expect(day?.publishedCount).toBe(2)
    expect(day?.views).toBe(15)
  })
})
