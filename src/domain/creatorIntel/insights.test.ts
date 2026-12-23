import { describe, expect, it } from 'vitest'

import { generateCreatorIntelInsights } from '@/domain/creatorIntel/insights'

describe('creator intel insights', () => {
  it('returns only a limitation when no account is authorized', () => {
    const insights = generateCreatorIntelInsights({
      generatedAt: '2026-12-23T06:00:00.000Z',
      authorizedAccountCount: 0,
      unauthorizedAccountCount: 2,
      contents: [
        {
          id: 'unauthorized-content',
          title: 'Should not appear',
          creatorId: 'c1',
          creatorName: 'Hidden',
          platform: 'youtube',
          views: '999',
          likes: '9',
          source: 'authorized_api',
          capturedAt: '2026-12-23T02:00:00.000Z',
        },
      ],
      followers: [],
    })

    expect(insights).toHaveLength(1)
    expect(insights[0]?.code).toBe('no_authorization')
    expect(insights[0]?.evidence[0]?.value).toBe('0')
  })

  it('cites source and capture time, and keeps missing views as a limitation', () => {
    const insights = generateCreatorIntelInsights({
      generatedAt: '2026-12-23T06:00:00.000Z',
      authorizedAccountCount: 1,
      unauthorizedAccountCount: 1,
      contents: [
        {
          id: 'known',
          title: 'Known views',
          creatorId: 'c1',
          creatorName: 'Intel Analyst',
          platform: 'youtube',
          views: '10',
          likes: '3',
          source: 'authorized_api',
          capturedAt: '2026-12-23T01:00:00.000Z',
        },
        {
          id: 'missing',
          title: 'Missing views',
          creatorId: 'c1',
          creatorName: 'Intel Analyst',
          platform: 'youtube',
          views: null,
          likes: null,
          source: 'authorized_api',
          capturedAt: '2026-12-23T02:00:00.000Z',
        },
      ],
      followers: [
        {
          accountId: 'a1',
          displayName: 'Intel Channel',
          followerCount: '120',
          source: 'authorized_api',
          capturedAt: '2026-12-23T02:00:00.000Z',
        },
      ],
    })

    expect(insights.some((item) => item.code === 'missing_views')).toBe(true)
    const top = insights.find((item) => item.id === 'top-content-known')
    expect(top?.params.views).toBe('10')
    expect(top?.source).toBe('authorized_api')
    expect(top?.capturedAt).toBe('2026-12-23T01:00:00.000Z')
    expect(insights.find((item) => item.code === 'follower_snapshot')?.params.followerCount).toBe(
      '120',
    )
    expect(insights.some((item) => item.params.title === 'Missing views')).toBe(false)
  })
})
