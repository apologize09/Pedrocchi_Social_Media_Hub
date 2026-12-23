import type {
  DiscoveredAccount,
  PageRequest,
  PageResult,
  ProviderResult,
} from '../../src/domain/creatorIntel/provider.ts'

const YOUTUBE_SEARCH_ENDPOINT = 'https://www.googleapis.com/youtube/v3/search'
const DEFAULT_PAGE_SIZE = 10
const MAX_PAGE_SIZE = 50

interface YoutubeSearchItem {
  id?: { kind?: string; channelId?: string }
  snippet?: {
    channelId?: string
    title?: string
    channelTitle?: string
    customUrl?: string
    thumbnails?: unknown
  }
}

interface YoutubeSearchResponse {
  nextPageToken?: string
  items?: YoutubeSearchItem[]
  error?: {
    code?: number
    message?: string
    errors?: Array<{ reason?: string; message?: string }>
  }
}

function pageSizeOf(page: PageRequest): number {
  const requested = page.pageSize ?? DEFAULT_PAGE_SIZE
  return Math.min(MAX_PAGE_SIZE, Math.max(1, requested))
}

function reasonOf(payload: YoutubeSearchResponse | null): string {
  return payload?.error?.errors?.[0]?.reason ?? ''
}

function mapYoutubeError(
  status: number,
  payload: YoutubeSearchResponse | null,
): ProviderResult<PageResult<DiscoveredAccount>> {
  const reason = reasonOf(payload)
  if (reason === 'quotaExceeded' || reason === 'dailyLimitExceeded') {
    return {
      ok: false,
      errorCode: 'QUOTA_EXCEEDED',
      unavailableReason: 'YouTube search quota is exhausted.',
    }
  }
  if (status === 429 || reason === 'rateLimitExceeded' || reason === 'userRateLimitExceeded') {
    return {
      ok: false,
      errorCode: 'RATE_LIMITED',
      unavailableReason: 'YouTube search is rate limited.',
      retryAfterSeconds: 60,
    }
  }
  if (reason === 'keyInvalid' || reason === 'ipRefererBlocked' || status === 401) {
    return {
      ok: false,
      errorCode: 'UNAUTHORIZED',
      unavailableReason: 'YouTube API key was rejected.',
    }
  }
  if (status === 403) {
    return {
      ok: false,
      errorCode: 'FORBIDDEN',
      unavailableReason: 'YouTube search is forbidden for this API key.',
    }
  }
  if (status >= 500) {
    return {
      ok: false,
      errorCode: 'TRANSIENT',
      unavailableReason: 'YouTube search is temporarily unavailable.',
    }
  }
  return {
    ok: false,
    errorCode: 'TRANSIENT',
    unavailableReason: 'YouTube search request failed.',
  }
}

function toDiscoveredAccount(item: YoutubeSearchItem): DiscoveredAccount | null {
  const channelId = item.id?.channelId ?? item.snippet?.channelId
  if (!channelId) return null
  const customUrl = item.snippet?.customUrl?.trim()
  const handle = customUrl ? customUrl.replace(/^@/, '') : undefined
  return {
    platform: 'youtube',
    platformUserId: channelId,
    handle,
    displayName: item.snippet?.title ?? item.snippet?.channelTitle,
    profileUrl: `https://youtube.com/channel/${channelId}`,
    raw: {
      channelId,
      title: item.snippet?.title ?? item.snippet?.channelTitle ?? null,
      customUrl: customUrl ?? null,
    },
  }
}

export async function searchYoutubeChannels(
  query: string,
  page: PageRequest,
  apiKey: string,
): Promise<ProviderResult<PageResult<DiscoveredAccount>>> {
  const trimmed = query.trim()
  if (!trimmed) {
    return {
      ok: false,
      errorCode: 'INVALID_URL',
      unavailableReason: 'Search query is required.',
    }
  }

  const url = new URL(YOUTUBE_SEARCH_ENDPOINT)
  url.searchParams.set('part', 'snippet')
  url.searchParams.set('type', 'channel')
  url.searchParams.set('q', trimmed)
  url.searchParams.set('maxResults', String(pageSizeOf(page)))
  url.searchParams.set('key', apiKey)
  if (page.cursor) url.searchParams.set('pageToken', page.cursor)

  let response: Response
  try {
    response = await fetch(url, {
      method: 'GET',
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
    })
  } catch {
    return {
      ok: false,
      errorCode: 'TRANSIENT',
      unavailableReason: 'YouTube search request failed.',
    }
  }

  let payload: YoutubeSearchResponse | null
  try {
    payload = (await response.json()) as YoutubeSearchResponse
  } catch {
    payload = null
  }

  if (!response.ok) return mapYoutubeError(response.status, payload)

  const items = (payload?.items ?? [])
    .map(toDiscoveredAccount)
    .filter((item): item is DiscoveredAccount => item !== null)

  return {
    ok: true,
    data: {
      items,
      nextCursor: payload?.nextPageToken,
    },
  }
}
