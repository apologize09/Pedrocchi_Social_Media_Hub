import { afterEach, describe, expect, it, vi } from 'vitest'

import { searchYoutubeChannels } from './youtubeSearch.ts'

describe('YouTube channel search', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('maps channel results and pagination without putting the key in account data', async () => {
    const fetchSpy = vi.fn(async (input: URL | string) => {
      const url = new URL(String(input))
      expect(url.origin).toBe('https://www.googleapis.com')
      expect(url.pathname).toBe('/youtube/v3/search')
      expect(url.searchParams.get('type')).toBe('channel')
      expect(url.searchParams.get('q')).toBe('acme coffee')
      expect(url.searchParams.get('maxResults')).toBe('5')
      expect(url.searchParams.get('pageToken')).toBe('page-2')
      return new Response(
        JSON.stringify({
          nextPageToken: 'page-3',
          items: [
            {
              id: { kind: 'youtube#channel', channelId: 'UCabcdefghijklmnopqrstuv' },
              snippet: { title: 'Acme Coffee', customUrl: '@acmecoffee' },
            },
          ],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      )
    })
    vi.stubGlobal('fetch', fetchSpy)

    const result = await searchYoutubeChannels(
      'acme coffee',
      { cursor: 'page-2', pageSize: 5 },
      'test-youtube-key-value',
    )
    expect(result.ok).toBe(true)
    expect(result.data?.nextCursor).toBe('page-3')
    expect(result.data?.items).toEqual([
      expect.objectContaining({
        platform: 'youtube',
        platformUserId: 'UCabcdefghijklmnopqrstuv',
        handle: 'acmecoffee',
        displayName: 'Acme Coffee',
        profileUrl: 'https://youtube.com/channel/UCabcdefghijklmnopqrstuv',
      }),
    ])
    expect(JSON.stringify(result.data)).not.toContain('test-youtube-key-value')
  })

  it('maps quota and rate-limit errors', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            error: { code: 403, errors: [{ reason: 'quotaExceeded' }] },
          }),
          { status: 403, headers: { 'content-type': 'application/json' } },
        ),
      ),
    )
    await expect(searchYoutubeChannels('acme', {}, 'key')).resolves.toMatchObject({
      ok: false,
      errorCode: 'QUOTA_EXCEEDED',
    })

    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            error: { code: 429, errors: [{ reason: 'rateLimitExceeded' }] },
          }),
          { status: 429, headers: { 'content-type': 'application/json' } },
        ),
      ),
    )
    await expect(searchYoutubeChannels('acme', {}, 'key')).resolves.toMatchObject({
      ok: false,
      errorCode: 'RATE_LIMITED',
    })
  })
})
