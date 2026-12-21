import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'

import type { MetricSnapshot, Post } from '@/domain/entities'
import { TargetProgressGroup } from '@/features/content-planner/components/TargetProgressCell'
import { LocaleProvider } from '@/i18n/LocaleProvider'

function snap(
  postId: string,
  metricKey: MetricSnapshot['metricKey'],
  metricValue: number,
): MetricSnapshot {
  return {
    id: `${postId}-${metricKey}`,
    workspaceId: 'w',
    brandId: 'b',
    postId,
    platform: 'instagram',
    metricKey,
    metricValue,
    capturedAt: '2026-11-12T00:00:00.000Z',
    source: 'manual',
    createdAt: '2026-11-12T00:00:00.000Z',
  }
}

function post(
  partial: Partial<Post> & Pick<Post, 'id' | 'platform' | 'title'>,
): Post {
  return {
    workspaceId: 'w',
    brandId: 'b',
    contentType: 'reel',
    status: 'published',
    hashtags: [],
    assetIds: [],
    assetLinks: [],
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
    ...partial,
  }
}

describe('TargetProgressGroup', () => {
  afterEach(() => {
    cleanup()
    localStorage.clear()
  })

  it('shows three metric chips in the collapsed summary without ellipsis', () => {
    const posts = [
      post({
        id: 'ig',
        platform: 'instagram',
        title: 'IG',
        targetMetricKey: 'reach',
        targetMetricValue: 1000,
        targetMetrics: [
          { metricKey: 'reach', metricValue: 1000 },
          { metricKey: 'impressions', metricValue: 2000 },
          { metricKey: 'likes', metricValue: 100 },
        ],
      }),
    ]
    const snapshotsByPost = new Map<string, MetricSnapshot[]>([
      [
        'ig',
        [
          snap('ig', 'reach', 100),
          snap('ig', 'impressions', 400),
          snap('ig', 'likes', 30),
        ],
      ],
    ])

    render(
      <LocaleProvider>
        <TargetProgressGroup
          posts={posts}
          snapshotsByPost={snapshotsByPost}
          showPlatformLabels={false}
        />
      </LocaleProvider>,
    )

    expect(
      screen.getByText('触达 10% · 曝光 20% · 点赞 30%'),
    ).toBeInTheDocument()
    expect(screen.queryByText(/\.\.\./)).not.toBeInTheDocument()
  })

  it('summarizes metrics with data, hides no-data, and expands on click', async () => {
    const user = userEvent.setup()
    const posts = [
      post({
        id: 'ig',
        platform: 'instagram',
        title: 'IG',
        targetMetricKey: 'views',
        targetMetricValue: 1000,
        targetMetrics: [
          { metricKey: 'views', metricValue: 1000 },
          { metricKey: 'reach', metricValue: 500 },
          { metricKey: 'likes', metricValue: 100 },
        ],
      }),
      post({
        id: 'yt',
        platform: 'youtube',
        title: 'YT',
        contentGroupId: 'g1',
        targetMetricKey: 'views',
        targetMetricValue: 2000,
        targetMetrics: [{ metricKey: 'views', metricValue: 2000 }],
      }),
    ]
    const snapshotsByPost = new Map<string, MetricSnapshot[]>([
      ['ig', [snap('ig', 'views', 800), snap('ig', 'reach', 400)]],
      ['yt', [snap('yt', 'views', 2200)]],
    ])

    render(
      <LocaleProvider>
        <TargetProgressGroup
          posts={posts}
          snapshotsByPost={snapshotsByPost}
          showPlatformLabels
        />
      </LocaleProvider>,
    )

    // Summary: chips only for metrics with data; likes (no data) hidden.
    expect(screen.getByText(/Instagram/)).toBeInTheDocument()
    expect(screen.getByText(/观看 80%/)).toBeInTheDocument()
    expect(screen.getByText(/触达 80%/)).toBeInTheDocument()
    expect(screen.queryByText(/点赞/)).not.toBeInTheDocument()
    expect(screen.getByText('另 1 项无数据')).toBeInTheDocument()
    expect(screen.queryByText('800 / 1000')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '展开' }))
    const panel = screen.getByRole('dialog', { name: '目标进度' })
    expect(panel).toBeInTheDocument()
    expect(panel).toHaveTextContent('800 / 1000')
    expect(panel).toHaveTextContent('400 / 500')
    expect(panel).toHaveTextContent(/点赞/)
    expect(screen.getAllByRole('button', { name: '收起' }).length).toBeGreaterThan(0)
  })
})
