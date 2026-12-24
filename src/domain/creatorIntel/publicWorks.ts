import { looksLikeLoginWall } from './publicProfile'
import type { IntelPlatform } from './types'
import type { ParsedCreatorUrl } from './urlSafety'

export type PublicWorksFetchStatus = 'ok' | 'partial' | 'login_required' | 'unavailable' | 'failed'

export interface PublicWorkItem {
  platformContentId: string
  contentType: string | null
  title: string | null
  caption: string | null
  permalink: string | null
  thumbnailUrl: string | null
  publishedAt: string | null
  publishedText: string | null
  durationSeconds: number | null
  views: number | null
  likes: number | null
  comments: number | null
  raw: unknown
}

export interface PublicWorksSnapshot {
  platform: IntelPlatform
  profileUrl: string
  listingUrl: string
  items: PublicWorkItem[]
  fetchStatus: PublicWorksFetchStatus
  fetchedAt: string
  source: 'public_page'
  failureReason: string | null
}

const MAX_PUBLIC_WORKS = 50

export function publicWorksListingUrl(parsed: ParsedCreatorUrl): string {
  return publicWorksListingUrls(parsed)[0] ?? parsed.profileUrl
}

export function publicWorksListingUrls(parsed: ParsedCreatorUrl): string[] {
  if (parsed.platform !== 'youtube') return [parsed.profileUrl]
  const videos = youtubeTabUrl(parsed.profileUrl, 'videos')
  return [videos, youtubeTabUrl(parsed.profileUrl, 'shorts')]
}

function youtubeTabUrl(profileUrl: string, tab: 'videos' | 'shorts'): string {
  const url = new URL(profileUrl)
  const path = url.pathname.replace(/\/$/, '').replace(/\/(videos|shorts)$/, '')
  url.pathname = `${path}/${tab}`
  url.search = ''
  url.hash = ''
  return url.toString()
}

export function emptyPublicWorks(
  parsed: ParsedCreatorUrl,
  listingUrl: string,
  fetchStatus: PublicWorksFetchStatus,
  failureReason: string | null,
  fetchedAt = new Date().toISOString(),
): PublicWorksSnapshot {
  return {
    platform: parsed.platform,
    profileUrl: parsed.profileUrl,
    listingUrl,
    items: [],
    fetchStatus,
    fetchedAt,
    source: 'public_page',
    failureReason,
  }
}

export function parsePublicWorksHtml(input: {
  parsed: ParsedCreatorUrl
  listingUrl: string
  finalUrl: string
  html: string
  fetchedAt?: string
}): PublicWorksSnapshot {
  const fetchedAt = input.fetchedAt ?? new Date().toISOString()
  if (looksLikeLoginWall(input.finalUrl, input.html)) {
    return emptyPublicWorks(
      input.parsed,
      input.listingUrl,
      'login_required',
      'Public works page requires login',
      fetchedAt,
    )
  }

  const items =
    input.parsed.platform === 'youtube'
      ? parseYouTubeWorks(input.html, fetchedAt)
      : input.parsed.platform === 'tiktok'
        ? parseTikTokWorks(input.html, input.parsed.handle ?? input.parsed.idOrHandle)
        : input.parsed.platform === 'instagram'
          ? parseInstagramWorks(input.html, input.parsed.handle ?? input.parsed.idOrHandle)
          : parseFacebookWorks(input.html, input.parsed.handle ?? input.parsed.idOrHandle)

  if (items.length === 0) {
    const listed = listingLooksReadable(input.parsed.platform, input.html)
    return emptyPublicWorks(
      input.parsed,
      input.listingUrl,
      listed ? 'ok' : 'unavailable',
      listed ? null : 'Public works list was not visible on the page',
      fetchedAt,
    )
  }

  return {
    platform: input.parsed.platform,
    profileUrl: input.parsed.profileUrl,
    listingUrl: input.listingUrl,
    items: items.slice(0, MAX_PUBLIC_WORKS),
    fetchStatus: items.some((item) => item.title && item.permalink) ? 'ok' : 'partial',
    fetchedAt,
    source: 'public_page',
    failureReason: null,
  }
}

function listingLooksReadable(platform: IntelPlatform, html: string): boolean {
  if (platform === 'youtube') {
    return (
      html.includes('ytInitialData') &&
      (html.includes('lockupViewModel') ||
        html.includes('shortsLockupViewModel') ||
        html.includes('videoRenderer') ||
        html.includes('"tabRenderer"'))
    )
  }
  if (platform === 'tiktok') {
    const videoCount = readTikTokVideoCount(html)
    return videoCount === 0
  }
  if (platform === 'instagram') {
    return html.includes('edge_owner_to_timeline_media') || html.includes('"shortcode"')
  }
  return html.includes('"post_id"') || html.includes('creation_time')
}

function parseYouTubeWorks(html: string, fetchedAt: string): PublicWorkItem[] {
  const data = extractJsonAfter(html, 'ytInitialData')
  const items: PublicWorkItem[] = []
  const seen = new Set<string>()
  if (data) {
    walk(data, (node) => {
      const lockup = asRecord(node.lockupViewModel)
      if (lockup) {
        const item = workFromYouTubeLockup(lockup, fetchedAt)
        if (item && !seen.has(item.platformContentId)) {
          seen.add(item.platformContentId)
          items.push(item)
        }
      }
      const renderer = asRecord(node.videoRenderer) ?? asRecord(node.gridVideoRenderer)
      if (renderer) {
        const item = workFromYouTubeRenderer(renderer, fetchedAt)
        if (item && !seen.has(item.platformContentId)) {
          seen.add(item.platformContentId)
          items.push(item)
        }
      }
      const shortLockup = asRecord(node.shortsLockupViewModel)
      if (shortLockup) {
        const item = workFromYouTubeShort(shortLockup)
        if (item && !seen.has(item.platformContentId)) {
          seen.add(item.platformContentId)
          items.push(item)
        }
      }
    })
  }
  return items
}

function workFromYouTubeLockup(lockup: Record<string, unknown>, fetchedAt: string): PublicWorkItem | null {
  const videoId = typeof lockup.contentId === 'string' ? lockup.contentId : null
  if (!videoId || lockup.contentType === 'LOCKUP_CONTENT_TYPE_PLAYLIST') return null
  const metadata = asRecord(asRecord(lockup.metadata)?.lockupMetadataViewModel)
  const title = textContent(metadata?.title)
  const rows = metadataRows(metadata)
  const viewsText = rows.find((row) => /view/i.test(row.label) || /view/i.test(row.text))
  const publishedText = rows.find((row) => /ago|前/i.test(row.label) || /ago|前/i.test(row.text))
  const thumbnail = firstThumbnail(lockup)
  const duration = durationFromLockup(lockup)
  return {
    platformContentId: videoId,
    contentType: 'video',
    title,
    caption: null,
    permalink: `https://www.youtube.com/watch?v=${videoId}`,
    thumbnailUrl: thumbnail,
    publishedAt: parseRelativePublishedAt(publishedText?.label || publishedText?.text || null, fetchedAt),
    publishedText: publishedText?.label || publishedText?.text || null,
    durationSeconds: duration,
    views: parsePublicCount(viewsText?.label || viewsText?.text || null),
    likes: null,
    comments: null,
    raw: { videoId, title, viewsText: viewsText?.label ?? viewsText?.text ?? null, publishedText: publishedText?.label ?? null },
  }
}

function workFromYouTubeShort(lockup: Record<string, unknown>): PublicWorkItem | null {
  const endpoint = asRecord(asRecord(asRecord(lockup.onTap)?.innertubeCommand)?.reelWatchEndpoint)
  const videoId =
    (typeof endpoint?.videoId === 'string' && endpoint.videoId) ||
    shortIdFromEntity(lockup.entityId) ||
    shortIdFromUrl(asRecord(asRecord(asRecord(lockup.onTap)?.innertubeCommand)?.commandMetadata)?.webCommandMetadata)
  if (!videoId) return null
  const overlay = asRecord(lockup.overlayMetadata)
  const title = textContent(overlay?.primaryText)
  const viewsText = shortViewsText(overlay) ?? viewsFromAccessibility(lockup.accessibilityText)
  return {
    platformContentId: videoId,
    contentType: 'short',
    title,
    caption: null,
    permalink: `https://www.youtube.com/shorts/${videoId}`,
    thumbnailUrl: firstThumbnail(lockup.thumbnailViewModel) ?? firstThumbnail(endpoint?.thumbnail),
    publishedAt: null,
    publishedText: null,
    durationSeconds: null,
    views: parsePublicCount(viewsText),
    likes: null,
    comments: null,
    raw: { videoId, title, viewsText, accessibilityText: lockup.accessibilityText ?? null },
  }
}

function shortIdFromEntity(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const match = value.match(/shorts-shelf-item-([A-Za-z0-9_-]{6,})/)
  return match?.[1] ?? null
}

function shortIdFromUrl(value: unknown): string | null {
  const url = asRecord(value)?.url
  if (typeof url !== 'string') return null
  const match = url.match(/\/shorts\/([A-Za-z0-9_-]{6,})/)
  return match?.[1] ?? null
}

function shortViewsText(overlay: Record<string, unknown> | null): string | null {
  const parts = asRecord(overlay?.secondRow)?.metadataParts
  if (!Array.isArray(parts)) return null
  for (const part of parts) {
    const text = textContent(asRecord(part)?.text)
    if (text) return text
  }
  return null
}

function viewsFromAccessibility(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const match = value.match(/([\d.,]+\s*(?:million|billion|thousand|[kmb])?)\s*views?/i)
  return match?.[1] ?? null
}

function workFromYouTubeRenderer(renderer: Record<string, unknown>, fetchedAt: string): PublicWorkItem | null {
  const videoId = typeof renderer.videoId === 'string' ? renderer.videoId : null
  if (!videoId) return null
  const title = textFromRuns(renderer.title)
  const viewsText = textFromRuns(renderer.viewCountText) ?? textFromRuns(renderer.shortViewCountText)
  const publishedText = textFromRuns(renderer.publishedTimeText)
  return {
    platformContentId: videoId,
    contentType: 'video',
    title,
    caption: null,
    permalink: `https://www.youtube.com/watch?v=${videoId}`,
    thumbnailUrl: firstThumbnail(renderer),
    publishedAt: parseRelativePublishedAt(publishedText, fetchedAt),
    publishedText,
    durationSeconds: parseDuration(textFromRuns(renderer.lengthText)),
    views: parsePublicCount(viewsText),
    likes: null,
    comments: null,
    raw: { videoId, title, viewsText, publishedText },
  }
}

function parseTikTokWorks(html: string, handle: string): PublicWorkItem[] {
  const data = extractScriptJson(html, '__UNIVERSAL_DATA_FOR_REHYDRATION__')
  const itemList = findItemList(data)
  const items: PublicWorkItem[] = []
  for (const entry of itemList) {
    const record = asRecord(entry)
    if (!record) continue
    const id = stringId(record.id)
    if (!id) continue
    const stats = asRecord(record.stats) ?? asRecord(record.statsV2)
    const video = asRecord(record.video)
    const createTime = numberOrNull(record.createTime)
    items.push({
      platformContentId: id,
      contentType: 'video',
      title: stringOrNull(record.desc) ?? stringOrNull(record.title),
      caption: stringOrNull(record.desc),
      permalink: `https://www.tiktok.com/@${handle}/video/${id}`,
      thumbnailUrl: stringOrNull(video?.cover) ?? stringOrNull(video?.originCover),
      publishedAt: createTime ? new Date(createTime * 1000).toISOString() : null,
      publishedText: null,
      durationSeconds: numberOrNull(video?.duration),
      views: numberOrNull(stats?.playCount),
      likes: numberOrNull(stats?.diggCount),
      comments: numberOrNull(stats?.commentCount),
      raw: { id, desc: record.desc ?? null, createTime, stats },
    })
  }
  return items
}

function parseInstagramWorks(html: string, handle: string): PublicWorkItem[] {
  const items: PublicWorkItem[] = []
  const seen = new Set<string>()
  const pattern = /"shortcode"\s*:\s*"([^"]+)"/g
  for (const match of html.matchAll(pattern)) {
    const shortcode = match[1]
    if (!shortcode || seen.has(shortcode)) continue
    const window = html.slice(Math.max(0, match.index - 400), match.index + 800)
    const takenAt = numberOrNull(window.match(/"taken_at_timestamp"\s*:\s*(\d+)/)?.[1])
    const views = parsePublicCount(window.match(/"video_view_count"\s*:\s*(\d+)/)?.[1] ?? null)
    const likes = parsePublicCount(
      window.match(/"edge_liked_by"\s*:\s*\{\s*"count"\s*:\s*(\d+)/)?.[1] ??
        window.match(/"edge_media_preview_like"\s*:\s*\{\s*"count"\s*:\s*(\d+)/)?.[1] ??
        null,
    )
    const caption = decodeJsonString(window.match(/"text"\s*:\s*"((?:\\.|[^"\\])*)"/)?.[1] ?? null)
    seen.add(shortcode)
    items.push({
      platformContentId: shortcode,
      contentType: 'post',
      title: caption,
      caption,
      permalink: `https://www.instagram.com/p/${shortcode}/`,
      thumbnailUrl: null,
      publishedAt: takenAt ? new Date(takenAt * 1000).toISOString() : null,
      publishedText: null,
      durationSeconds: null,
      views,
      likes,
      comments: null,
      raw: { shortcode, handle },
    })
  }
  return items
}

function parseFacebookWorks(html: string, handle: string): PublicWorkItem[] {
  const items: PublicWorkItem[] = []
  const seen = new Set<string>()
  const pattern = /"post_id"\s*:\s*"(\d+)"/g
  for (const match of html.matchAll(pattern)) {
    const postId = match[1]
    if (!postId || seen.has(postId)) continue
    const window = html.slice(Math.max(0, match.index - 1200), match.index + 2500)
    const created = numberOrNull(window.match(/"creation_time"\s*:\s*(\d+)/)?.[1])
    const message = decodeJsonString(window.match(/"message"\s*:\s*\{\s*"text"\s*:\s*"((?:\\.|[^"\\])*)"/)?.[1] ?? null)
    const permalink =
      decodeJsonString(window.match(/"url"\s*:\s*"(https:\\\/\\\/www\.facebook\.com\\\/[^"]+)"/)?.[1] ?? null) ??
      `https://www.facebook.com/${handle}/posts/${postId}`
    const views = parsePublicCount(
      window.match(/"video_view_count"\s*:\s*(\d+)/)?.[1] ??
        window.match(/"play_count"\s*:\s*(\d+)/)?.[1] ??
        null,
    )
    const likes = parsePublicCount(window.match(/"reaction_count"\s*:\s*\{\s*"count"\s*:\s*(\d+)/)?.[1] ?? null)
    seen.add(postId)
    items.push({
      platformContentId: postId,
      contentType: 'post',
      title: message,
      caption: message,
      permalink: permalink.replace(/\\\//g, '/'),
      thumbnailUrl: null,
      publishedAt: created ? new Date(created * 1000).toISOString() : null,
      publishedText: null,
      durationSeconds: null,
      views,
      likes,
      comments: null,
      raw: { postId, message, created },
    })
  }
  return items
}

function readTikTokVideoCount(html: string): number | null {
  const data = extractScriptJson(html, '__UNIVERSAL_DATA_FOR_REHYDRATION__')
  let found: number | null = null
  if (data) {
    walk(data, (node) => {
      if (found != null) return
      const stats = asRecord(node.stats)
      const count = numberOrNull(stats?.videoCount)
      if (count != null) found = count
    })
  }
  return found
}

function findItemList(data: unknown): unknown[] {
  let found: unknown[] = []
  if (!data) return found
  walk(data, (node) => {
    if (found.length > 0) return
    if (Array.isArray(node.itemList) && node.itemList.length > 0) found = node.itemList
  })
  return found
}

function metadataRows(metadata: Record<string, unknown> | null): Array<{ text: string; label: string }> {
  const rows = asRecord(asRecord(metadata?.metadata)?.contentMetadataViewModel)?.metadataRows
  if (!Array.isArray(rows)) return []
  const parts: Array<{ text: string; label: string }> = []
  for (const row of rows) {
    const metadataParts = asRecord(row)?.metadataParts
    if (!Array.isArray(metadataParts)) continue
    for (const part of metadataParts) {
      const record = asRecord(part)
      const text = textContent(record?.text) ?? ''
      const label = typeof record?.accessibilityLabel === 'string' ? record.accessibilityLabel : text
      if (text || label) parts.push({ text, label })
    }
  }
  return parts
}

function durationFromLockup(lockup: Record<string, unknown>): number | null {
  let duration: number | null = null
  walk(lockup.contentImage, (node) => {
    if (duration != null) return
    const badge = asRecord(node.thumbnailBadgeViewModel)
    duration = parseDuration(typeof badge?.text === 'string' ? badge.text : null)
  })
  return duration
}

function firstThumbnail(node: unknown): string | null {
  let url: string | null = null
  walk(node, (record) => {
    if (url) return
    const sources = asRecord(record.image)?.sources ?? record.sources
    if (!Array.isArray(sources)) return
    for (const source of sources) {
      const candidate = asRecord(source)?.url
      if (typeof candidate === 'string' && candidate.startsWith('https://')) {
        url = candidate
        return
      }
    }
  })
  return url
}

export function parsePublicCount(raw: string | null): number | null {
  if (!raw) return null
  const normalized = raw.replace(/,/g, '').trim()
  const match = normalized.match(/([\d.]+)\s*(million|billion|thousand|[kmb])?/i)
  if (!match) return null
  const base = Number(match[1])
  if (!Number.isFinite(base)) return null
  const unit = (match[2] ?? '').toLowerCase()
  const factor =
    unit === 'b' || unit === 'billion'
      ? 1_000_000_000
      : unit === 'm' || unit === 'million'
        ? 1_000_000
        : unit === 'k' || unit === 'thousand'
          ? 1_000
          : 1
  return Math.round(base * factor)
}

export function parseRelativePublishedAt(raw: string | null, fetchedAt: string): string | null {
  if (!raw) return null
  const fetched = Date.parse(fetchedAt)
  if (!Number.isFinite(fetched)) return null
  const match = raw
    .toLowerCase()
    .match(/(\d+)\s*(second|minute|hour|day|week|month|year|秒|分钟|小时|天|周|月|年)/)
  if (!match) return null
  const amount = Number(match[1])
  const unit = match[2]
  const ms =
    unit.startsWith('second') || unit === '秒'
      ? 1000
      : unit.startsWith('minute') || unit === '分钟'
        ? 60_000
        : unit.startsWith('hour') || unit === '小时'
          ? 3_600_000
          : unit.startsWith('day') || unit === '天'
            ? 86_400_000
            : unit.startsWith('week') || unit === '周'
              ? 7 * 86_400_000
              : unit.startsWith('month') || unit === '月'
                ? 30 * 86_400_000
                : 365 * 86_400_000
  return new Date(fetched - amount * ms).toISOString()
}

function parseDuration(raw: string | null): number | null {
  if (!raw) return null
  const parts = raw.split(':').map((part) => Number(part))
  if (parts.some((part) => !Number.isFinite(part))) return null
  return parts.reduce((total, part) => total * 60 + part, 0)
}

function extractJsonAfter(html: string, marker: string): unknown {
  const index = html.indexOf(marker)
  if (index < 0) return null
  const start = html.indexOf('{', index)
  if (start < 0) return null
  return parseBalancedJson(html, start)
}

function extractScriptJson(html: string, id: string): unknown {
  const match = html.match(new RegExp(`id="${id}"[^>]*>\\s*(\\{[\\s\\S]*?\\})\\s*</script>`))
  if (!match?.[1]) return null
  try {
    return JSON.parse(match[1]) as unknown
  } catch {
    return null
  }
}

function parseBalancedJson(html: string, start: number): unknown {
  let depth = 0
  let inString = false
  let escaped = false
  for (let index = start; index < html.length; index += 1) {
    const char = html[index]
    if (inString) {
      if (escaped) escaped = false
      else if (char === '\\') escaped = true
      else if (char === '"') inString = false
      continue
    }
    if (char === '"') inString = true
    else if (char === '{') depth += 1
    else if (char === '}') {
      depth -= 1
      if (depth === 0) {
        try {
          return JSON.parse(html.slice(start, index + 1)) as unknown
        } catch {
          return null
        }
      }
    }
  }
  return null
}

function walk(value: unknown, visit: (node: Record<string, unknown>) => void) {
  if (Array.isArray(value)) {
    for (const item of value) walk(item, visit)
    return
  }
  const record = asRecord(value)
  if (!record) return
  visit(record)
  for (const child of Object.values(record)) walk(child, visit)
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null
}

function textContent(value: unknown): string | null {
  const record = asRecord(value)
  if (typeof record?.content === 'string' && record.content.trim()) return record.content.trim()
  return textFromRuns(value)
}

function textFromRuns(value: unknown): string | null {
  if (typeof value === 'string' && value.trim()) return value.trim()
  const record = asRecord(value)
  if (typeof record?.simpleText === 'string' && record.simpleText.trim()) return record.simpleText.trim()
  if (!Array.isArray(record?.runs)) return null
  const text = record.runs
    .map((run) => (typeof asRecord(run)?.text === 'string' ? String(asRecord(run)?.text) : ''))
    .join('')
    .trim()
  return text || null
}

function stringOrNull(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

function stringId(value: unknown): string | null {
  if (typeof value === 'string' && value.trim()) return value.trim()
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return null
}

function numberOrNull(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim() && Number.isFinite(Number(value))) return Number(value)
  return null
}

function decodeJsonString(value: string | null): string | null {
  if (!value) return null
  try {
    return JSON.parse(`"${value}"`) as string
  } catch {
    return value
  }
}
