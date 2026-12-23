import type { IntelPlatform } from '../../src/domain/creatorIntel/types.ts'
import { officialFetch } from '../net/officialFetch.ts'

export interface CollectedProfile {
  platformUserId: string
  handle?: string
  displayName?: string
  profileUrl?: string
  followerCount: number | null
  followingCount: number | null
  contentCount: number | null
  views: number | null
  likes: number | null
  raw: unknown
}

export interface CollectedContent {
  platformContentId: string
  contentType?: string
  title?: string
  caption?: string
  permalink?: string
  thumbnailUrl?: string
  publishedAt?: string
  durationSeconds?: number
  views: number | null
  reach: number | null
  impressions: number | null
  likes: number | null
  comments: number | null
  shares: number | null
  saves: number | null
  watchTimeSeconds: number | null
  raw: unknown
}

export interface CollectPageResult {
  profile?: CollectedProfile
  contents: CollectedContent[]
  nextCursor?: string
}

export class CollectError extends Error {
  constructor(
    public readonly code:
      | 'UNAUTHORIZED'
      | 'FORBIDDEN'
      | 'NOT_FOUND'
      | 'RATE_LIMITED'
      | 'QUOTA_EXCEEDED'
      | 'TRANSIENT'
      | 'UNAVAILABLE',
    message: string,
    public readonly retryAfterSeconds?: number,
  ) {
    super(message)
  }
}

function asNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const parsed = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

async function readJson(response: Response): Promise<Record<string, unknown>> {
  try {
    return (await response.json()) as Record<string, unknown>
  } catch {
    throw new CollectError('TRANSIENT', 'Official API returned invalid JSON')
  }
}

function throwHttp(response: Response, payload: Record<string, unknown>): never {
  if (response.status === 401) throw new CollectError('UNAUTHORIZED', 'Authorization expired')
  if (response.status === 403) throw new CollectError('FORBIDDEN', 'Authorization is missing required scopes')
  if (response.status === 404) throw new CollectError('NOT_FOUND', 'Authorized resource was not found')
  if (response.status === 429) {
    throw new CollectError('RATE_LIMITED', 'Official API rate limited the request', 60)
  }
  if (response.status >= 500) throw new CollectError('TRANSIENT', 'Official API is temporarily unavailable')
  const message =
    typeof payload.error === 'object' && payload.error && 'message' in payload.error
      ? String((payload.error as { message?: string }).message ?? 'Official API request failed')
      : 'Official API request failed'
  throw new CollectError('UNAVAILABLE', message)
}

async function authorizedGet(url: string, accessToken: string): Promise<Record<string, unknown>> {
  const response = await officialFetch(url, {
    headers: { authorization: `Bearer ${accessToken}` },
  })
  const payload = await readJson(response)
  if (!response.ok) throwHttp(response, payload)
  return payload
}

async function collectYoutube(input: {
  platformUserId: string
  accessToken: string
  cursor?: string
}): Promise<CollectPageResult> {
  const channelUrl = new URL('https://www.googleapis.com/youtube/v3/channels')
  channelUrl.searchParams.set('part', 'snippet,statistics,contentDetails')
  channelUrl.searchParams.set('id', input.platformUserId)
  const channelPayload = await authorizedGet(channelUrl.toString(), input.accessToken)
  const channel = Array.isArray(channelPayload.items) ? channelPayload.items[0] : undefined
  if (!channel || typeof channel !== 'object') {
    throw new CollectError('NOT_FOUND', 'YouTube channel was not found for this authorization')
  }
  const channelRow = channel as {
    id?: string
    snippet?: { title?: string; customUrl?: string }
    statistics?: { subscriberCount?: string; videoCount?: string; viewCount?: string }
    contentDetails?: { relatedPlaylists?: { uploads?: string } }
  }
  const profile: CollectedProfile = {
    platformUserId: channelRow.id ?? input.platformUserId,
    handle: channelRow.snippet?.customUrl,
    displayName: channelRow.snippet?.title,
    profileUrl: `https://www.youtube.com/channel/${channelRow.id ?? input.platformUserId}`,
    followerCount: asNumber(channelRow.statistics?.subscriberCount),
    followingCount: null,
    contentCount: asNumber(channelRow.statistics?.videoCount),
    views: asNumber(channelRow.statistics?.viewCount),
    likes: null,
    raw: channelRow,
  }

  const uploads = channelRow.contentDetails?.relatedPlaylists?.uploads
  if (!uploads) {
    return { profile, contents: [] }
  }

  const playlistUrl = new URL('https://www.googleapis.com/youtube/v3/playlistItems')
  playlistUrl.searchParams.set('part', 'snippet,contentDetails')
  playlistUrl.searchParams.set('playlistId', uploads)
  playlistUrl.searchParams.set('maxResults', '25')
  if (input.cursor) playlistUrl.searchParams.set('pageToken', input.cursor)
  const playlistPayload = await authorizedGet(playlistUrl.toString(), input.accessToken)
  const items = Array.isArray(playlistPayload.items) ? playlistPayload.items : []
  const videoIds = items
    .map((item) => {
      const row = item as { contentDetails?: { videoId?: string }; snippet?: { resourceId?: { videoId?: string } } }
      return row.contentDetails?.videoId ?? row.snippet?.resourceId?.videoId
    })
    .filter((id): id is string => Boolean(id))

  const statsById = new Map<string, Record<string, unknown>>()
  if (videoIds.length > 0) {
    const videosUrl = new URL('https://www.googleapis.com/youtube/v3/videos')
    videosUrl.searchParams.set('part', 'snippet,statistics,contentDetails')
    videosUrl.searchParams.set('id', videoIds.join(','))
    const videosPayload = await authorizedGet(videosUrl.toString(), input.accessToken)
    for (const item of Array.isArray(videosPayload.items) ? videosPayload.items : []) {
      const row = item as { id?: string }
      if (row.id) statsById.set(row.id, item as Record<string, unknown>)
    }
  }

  const contents: CollectedContent[] = videoIds.map((videoId) => {
    const video = statsById.get(videoId) as
      | {
          snippet?: { title?: string; description?: string; publishedAt?: string; thumbnails?: { default?: { url?: string } } }
          statistics?: { viewCount?: string; likeCount?: string; commentCount?: string }
        }
      | undefined
    return {
      platformContentId: videoId,
      contentType: 'video',
      title: video?.snippet?.title,
      caption: video?.snippet?.description,
      permalink: `https://www.youtube.com/watch?v=${videoId}`,
      thumbnailUrl: video?.snippet?.thumbnails?.default?.url,
      publishedAt: video?.snippet?.publishedAt,
      views: asNumber(video?.statistics?.viewCount),
      reach: null,
      impressions: null,
      likes: asNumber(video?.statistics?.likeCount),
      comments: asNumber(video?.statistics?.commentCount),
      shares: null,
      saves: null,
      watchTimeSeconds: null,
      raw: video ?? { id: videoId },
    }
  })

  return {
    profile,
    contents,
    nextCursor: typeof playlistPayload.nextPageToken === 'string' ? playlistPayload.nextPageToken : undefined,
  }
}

async function collectFacebook(input: {
  platformUserId: string
  accessToken: string
  cursor?: string
}): Promise<CollectPageResult> {
  const pageUrl = new URL(`https://graph.facebook.com/v21.0/${encodeURIComponent(input.platformUserId)}`)
  pageUrl.searchParams.set('fields', 'id,name,fan_count,followers_count')
  pageUrl.searchParams.set('access_token', input.accessToken)
  const pageResponse = await officialFetch(pageUrl.toString())
  const pagePayload = await readJson(pageResponse)
  if (!pageResponse.ok) throwHttp(pageResponse, pagePayload)

  const postsUrl = new URL(
    `https://graph.facebook.com/v21.0/${encodeURIComponent(input.platformUserId)}/published_posts`,
  )
  postsUrl.searchParams.set('fields', 'id,message,created_time,permalink_url,full_picture')
  postsUrl.searchParams.set('limit', '25')
  postsUrl.searchParams.set('access_token', input.accessToken)
  if (input.cursor) postsUrl.searchParams.set('after', input.cursor)
  const postsResponse = await officialFetch(postsUrl.toString())
  const postsPayload = await readJson(postsResponse)
  if (!postsResponse.ok) throwHttp(postsResponse, postsPayload)

  const contents = (Array.isArray(postsPayload.data) ? postsPayload.data : []).map((item) => {
    const row = item as {
      id?: string
      message?: string
      created_time?: string
      permalink_url?: string
      full_picture?: string
    }
    return {
      platformContentId: String(row.id ?? ''),
      contentType: 'post',
      title: row.message,
      caption: row.message,
      permalink: row.permalink_url,
      thumbnailUrl: row.full_picture,
      publishedAt: row.created_time,
      views: null,
      reach: null,
      impressions: null,
      likes: null,
      comments: null,
      shares: null,
      saves: null,
      watchTimeSeconds: null,
      raw: row,
    } satisfies CollectedContent
  }).filter((item) => item.platformContentId)

  const paging = postsPayload.paging as { cursors?: { after?: string }; next?: string } | undefined
  return {
    profile: {
      platformUserId: String(pagePayload.id ?? input.platformUserId),
      displayName: typeof pagePayload.name === 'string' ? pagePayload.name : undefined,
      profileUrl: `https://www.facebook.com/${input.platformUserId}`,
      followerCount: asNumber(pagePayload.followers_count ?? pagePayload.fan_count),
      followingCount: null,
      contentCount: null,
      views: null,
      likes: null,
      raw: pagePayload,
    },
    contents,
    nextCursor: paging?.next ? paging.cursors?.after : undefined,
  }
}

async function collectInstagram(input: {
  platformUserId: string
  accessToken: string
  cursor?: string
}): Promise<CollectPageResult> {
  const profileUrl = new URL(`https://graph.facebook.com/v21.0/${encodeURIComponent(input.platformUserId)}`)
  profileUrl.searchParams.set('fields', 'id,username,name,followers_count,follows_count,media_count')
  profileUrl.searchParams.set('access_token', input.accessToken)
  const profileResponse = await officialFetch(profileUrl.toString())
  const profilePayload = await readJson(profileResponse)
  if (!profileResponse.ok) throwHttp(profileResponse, profilePayload)

  const mediaUrl = new URL(`https://graph.facebook.com/v21.0/${encodeURIComponent(input.platformUserId)}/media`)
  mediaUrl.searchParams.set(
    'fields',
    'id,caption,media_type,permalink,timestamp,thumbnail_url,media_url,like_count,comments_count',
  )
  mediaUrl.searchParams.set('limit', '25')
  mediaUrl.searchParams.set('access_token', input.accessToken)
  if (input.cursor) mediaUrl.searchParams.set('after', input.cursor)
  const mediaResponse = await officialFetch(mediaUrl.toString())
  const mediaPayload = await readJson(mediaResponse)
  if (!mediaResponse.ok) throwHttp(mediaResponse, mediaPayload)

  const contents = (Array.isArray(mediaPayload.data) ? mediaPayload.data : []).map((item) => {
    const row = item as {
      id?: string
      caption?: string
      media_type?: string
      permalink?: string
      timestamp?: string
      thumbnail_url?: string
      media_url?: string
      like_count?: number
      comments_count?: number
    }
    return {
      platformContentId: String(row.id ?? ''),
      contentType: row.media_type,
      title: row.caption,
      caption: row.caption,
      permalink: row.permalink,
      thumbnailUrl: row.thumbnail_url ?? row.media_url,
      publishedAt: row.timestamp,
      views: null,
      reach: null,
      impressions: null,
      likes: asNumber(row.like_count),
      comments: asNumber(row.comments_count),
      shares: null,
      saves: null,
      watchTimeSeconds: null,
      raw: row,
    } satisfies CollectedContent
  }).filter((item) => item.platformContentId)

  const paging = mediaPayload.paging as { cursors?: { after?: string }; next?: string } | undefined
  return {
    profile: {
      platformUserId: String(profilePayload.id ?? input.platformUserId),
      handle: typeof profilePayload.username === 'string' ? profilePayload.username : undefined,
      displayName: typeof profilePayload.name === 'string' ? profilePayload.name : undefined,
      profileUrl:
        typeof profilePayload.username === 'string'
          ? `https://www.instagram.com/${profilePayload.username}/`
          : undefined,
      followerCount: asNumber(profilePayload.followers_count),
      followingCount: asNumber(profilePayload.follows_count),
      contentCount: asNumber(profilePayload.media_count),
      views: null,
      likes: null,
      raw: profilePayload,
    },
    contents,
    nextCursor: paging?.next ? paging.cursors?.after : undefined,
  }
}

async function collectTiktok(input: {
  accessToken: string
  cursor?: string
}): Promise<CollectPageResult> {
  const userUrl = new URL('https://open.tiktokapis.com/v2/user/info/')
  userUrl.searchParams.set('fields', 'open_id,union_id,avatar_url,display_name,username,follower_count,following_count,likes_count,video_count')
  const userPayload = await authorizedGet(userUrl.toString(), input.accessToken)
  const user = ((userPayload.data as { user?: Record<string, unknown> } | undefined)?.user ??
    {}) as Record<string, unknown>

  const listResponse = await officialFetch('https://open.tiktokapis.com/v2/video/list/?fields=id,title,video_description,create_time,share_url,cover_image_url,view_count,like_count,comment_count,share_count', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${input.accessToken}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      max_count: 20,
      cursor: input.cursor ? Number(input.cursor) : undefined,
    }),
  })
  const listPayload = await readJson(listResponse)
  if (!listResponse.ok) throwHttp(listResponse, listPayload)
  const data = (listPayload.data ?? {}) as {
    videos?: Array<Record<string, unknown>>
    cursor?: number
    has_more?: boolean
  }

  return {
    profile: {
      platformUserId: String(user.open_id ?? user.union_id ?? ''),
      handle: typeof user.username === 'string' ? user.username : undefined,
      displayName: typeof user.display_name === 'string' ? user.display_name : undefined,
      followerCount: asNumber(user.follower_count),
      followingCount: asNumber(user.following_count),
      contentCount: asNumber(user.video_count),
      views: null,
      likes: asNumber(user.likes_count),
      raw: user,
    },
    contents: (data.videos ?? []).map((video) => ({
      platformContentId: String(video.id ?? ''),
      contentType: 'video',
      title: typeof video.title === 'string' ? video.title : undefined,
      caption: typeof video.video_description === 'string' ? video.video_description : undefined,
      permalink: typeof video.share_url === 'string' ? video.share_url : undefined,
      thumbnailUrl: typeof video.cover_image_url === 'string' ? video.cover_image_url : undefined,
      publishedAt:
        typeof video.create_time === 'number'
          ? new Date(video.create_time * 1000).toISOString()
          : undefined,
      views: asNumber(video.view_count),
      reach: null,
      impressions: null,
      likes: asNumber(video.like_count),
      comments: asNumber(video.comment_count),
      shares: asNumber(video.share_count),
      saves: null,
      watchTimeSeconds: null,
      raw: video,
    })).filter((item) => item.platformContentId),
    nextCursor: data.has_more && data.cursor !== undefined ? String(data.cursor) : undefined,
  }
}

export async function collectAuthorizedPage(input: {
  platform: IntelPlatform
  platformUserId: string
  accessToken: string
  cursor?: string
}): Promise<CollectPageResult> {
  if (input.platform === 'youtube') return collectYoutube(input)
  if (input.platform === 'facebook') return collectFacebook(input)
  if (input.platform === 'instagram') return collectInstagram(input)
  return collectTiktok(input)
}
