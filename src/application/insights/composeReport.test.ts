import { describe, expect, it } from 'vitest'

import { composeReport } from '@/application/insights/composeReport'
import type { MetricSnapshot, Post } from '@/domain/entities'
import {
  computeCoverage,
  computeMetricTotals,
  groupByContentType,
  groupByPlatform,
  indexSnapshotsByPost,
  rankCreators,
  resolveDateRange,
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

describe('composeReport', () => {
  it('builds the 10-section report using the same filters/period as insights', () => {
    const posts = [
      post({ id: '1', title: 'One', platform: 'instagram', creatorId: 'c1' }),
      post({ id: '2', title: 'Two', platform: 'youtube' }),
    ]
    const byPost = indexSnapshotsByPost([
      snap('1', 'views', 100),
      snap('1', 'reach', 50),
      snap('1', 'impressions', 200),
      snap('2', 'views', 80),
    ])
    const range = resolveDateRange('last7', undefined, undefined, new Date('2026-11-11T00:00:00.000Z'))
    const report = composeReport({
      kind: 'weekly',
      brandName: 'Pedrocchi',
      workspaceName: 'Local',
      filtersSummary: 'platform=all',
      range,
      totals: computeMetricTotals(posts, [], byPost),
      coverage: computeCoverage(posts, byPost, range),
      platformRows: groupByPlatform(posts, byPost),
      contentTypeRows: groupByContentType(posts, byPost),
      creatorRanks: rankCreators(posts, byPost, [], {
        unassignedLabel: 'Unassigned',
        minPublishedCount: 1,
        sortBy: 'views',
      }),
      topPosts: topPostsByMetric(posts, byPost, 'views', 5),
      publishedPosts: posts,
      plannedPosts: [],
      snapshotsByPost: byPost,
      generatedAt: new Date('2026-11-11T12:00:00.000Z'),
    })

    expect(report.sections.map((section) => section.id)).toEqual([
      'cover',
      'executive',
      'kpi',
      'platform',
      'content',
      'creator',
      'publishing',
      'learnings',
      'actions',
      'appendix',
    ])
    expect(report.insights.length).toBeGreaterThan(0)
    expect(report.filtersSummary).toBe('platform=all')
    expect(report.brandName).toBe('Pedrocchi')

    const kpi = report.sections.find((section) => section.id === 'kpi')
    expect(kpi?.table?.rows).toEqual(
      expect.arrayContaining([['Impressions', 200]]),
    )
    const platform = report.sections.find((section) => section.id === 'platform')
    expect(platform?.table?.headers).toContain('Impressions')
    expect(platform?.table?.rows.some((row) => row.includes(200))).toBe(true)
  })
})
