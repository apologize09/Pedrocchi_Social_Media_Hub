import type { IntelPlatform } from './types'
import type { ParsedCreatorUrl } from './urlSafety'

export type PublicProfileFetchStatus = 'ok' | 'partial' | 'login_required' | 'failed'

export interface PublicProfileSnapshot {
  platform: IntelPlatform
  profileUrl: string
  handle: string | null
  platformUserId: string | null
  displayName: string | null
  avatarUrl: string | null
  bio: string | null
  followerCount: number | null
  followingCount: number | null
  contentCount: number | null
  verified: boolean | null
  profilePublic: boolean | null
  fetchStatus: PublicProfileFetchStatus
  missingFields: string[]
  fetchedAt: string
  source: 'public_page'
  failureReason: string | null
}

const PROFILE_FIELDS = [
  'displayName',
  'avatarUrl',
  'bio',
  'followerCount',
  'followingCount',
  'contentCount',
] as const

export function missingPublicProfileFields(
  profile: Pick<
    PublicProfileSnapshot,
    (typeof PROFILE_FIELDS)[number]
  >,
): string[] {
  return PROFILE_FIELDS.filter((field) => profile[field] == null || profile[field] === '')
}

export function emptyPublicProfile(
  parsed: ParsedCreatorUrl,
  fetchStatus: PublicProfileFetchStatus,
  failureReason: string | null,
  fetchedAt = new Date().toISOString(),
): PublicProfileSnapshot {
  const snapshot: PublicProfileSnapshot = {
    platform: parsed.platform,
    profileUrl: parsed.profileUrl,
    handle: parsed.handle ?? null,
    platformUserId: parsed.platformUserId ?? null,
    displayName: null,
    avatarUrl: null,
    bio: null,
    followerCount: null,
    followingCount: null,
    contentCount: null,
    verified: null,
    profilePublic: null,
    fetchStatus,
    missingFields: [],
    fetchedAt,
    source: 'public_page',
    failureReason,
  }
  snapshot.missingFields = missingPublicProfileFields(snapshot)
  return snapshot
}

export function parsePublicProfileHtml(input: {
  parsed: ParsedCreatorUrl
  html: string
  finalUrl: string
  fetchedAt?: string
}): PublicProfileSnapshot {
  const fetchedAt = input.fetchedAt ?? new Date().toISOString()
  if (looksLikeLoginWall(input.finalUrl, input.html)) {
    return emptyPublicProfile(
      input.parsed,
      'login_required',
      'Public profile requires login',
      fetchedAt,
    )
  }

  const meta = readMetaTags(input.html)
  const jsonLd = readJsonLdProfile(input.html)
  const tiktok =
    input.parsed.platform === 'tiktok'
      ? readTikTokPublicProfile(input.html, input.parsed.handle ?? input.parsed.platformUserId)
      : null

  const displayName =
    tiktok?.displayName ??
    jsonLd.displayName ??
    cleanText(meta['og:title'] ?? meta['twitter:title'] ?? null)
  const avatarUrl = safeHttpsUrl(
    tiktok?.avatarUrl ?? jsonLd.avatarUrl ?? meta['og:image'] ?? meta['twitter:image'] ?? null,
  )
  const bio =
    tiktok?.bio ??
    jsonLd.bio ??
    cleanText(meta['og:description'] ?? meta['twitter:description'] ?? meta.description ?? null)
  const followerCount =
    tiktok?.followerCount ??
    jsonLd.followerCount ??
    parseCountFromText(bio, ['followers', 'follower', '粉丝'])
  const followingCount = tiktok?.followingCount ?? null
  const contentCount = tiktok?.contentCount ?? null
  const verified = tiktok?.verified ?? null
  const profilePublic =
    tiktok?.profilePublic ?? (displayName || avatarUrl || bio ? true : null)

  const snapshot: PublicProfileSnapshot = {
    platform: input.parsed.platform,
    profileUrl: input.parsed.profileUrl,
    handle: tiktok?.handle ?? input.parsed.handle ?? jsonLd.handle ?? null,
    platformUserId: input.parsed.platformUserId ?? null,
    displayName,
    avatarUrl,
    bio,
    followerCount,
    followingCount,
    contentCount,
    verified,
    profilePublic,
    fetchStatus: 'partial',
    missingFields: [],
    fetchedAt,
    source: 'public_page',
    failureReason: null,
  }
  snapshot.missingFields = missingPublicProfileFields(snapshot)
  if (!displayName && !avatarUrl && !bio && followerCount == null) {
    snapshot.fetchStatus = 'failed'
    snapshot.failureReason = 'Public profile fields were not present'
  } else if (snapshot.missingFields.length === 0) {
    snapshot.fetchStatus = 'ok'
  } else {
    snapshot.fetchStatus = 'partial'
  }
  return snapshot
}

export function looksLikeLoginWall(finalUrl: string, html: string): boolean {
  const url = finalUrl.toLowerCase()
  if (url.includes('/accounts/login') || url.includes('/login')) return true
  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? ''
  return /^login$/i.test(title.trim()) || (/login/i.test(title) && /instagram|facebook|tiktok/i.test(title))
}

function readMetaTags(html: string): Record<string, string> {
  const tags = html.match(/<meta\b[^>]*>/gi) ?? []
  const meta: Record<string, string> = {}
  for (const tag of tags) {
    const key =
      attr(tag, 'property') ??
      attr(tag, 'name')
    const content = attr(tag, 'content')
    if (!key || content == null) continue
    const normalized = key.toLowerCase()
    if (!(normalized in meta)) meta[normalized] = decodeHtml(content)
  }
  return meta
}

function attr(tag: string, name: string): string | null {
  const match = tag.match(new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i'))
  return match?.[2] ?? match?.[3] ?? null
}

function readJsonLdProfile(html: string): {
  displayName: string | null
  avatarUrl: string | null
  bio: string | null
  handle: string | null
  followerCount: number | null
} {
  const empty = {
    displayName: null,
    avatarUrl: null,
    bio: null,
    handle: null,
    followerCount: null,
  }
  const blocks = html.match(
    /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  )
  if (!blocks) return empty
  for (const block of blocks) {
    const raw = block.replace(/^<script[^>]*>/i, '').replace(/<\/script>$/i, '')
    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>
      const entity =
        parsed.mainEntity && typeof parsed.mainEntity === 'object'
          ? (parsed.mainEntity as Record<string, unknown>)
          : parsed
      const stats = Array.isArray(entity.interactionStatistic)
        ? entity.interactionStatistic
        : []
      let followerCount: number | null = null
      for (const item of stats) {
        if (!item || typeof item !== 'object') continue
        const row = item as Record<string, unknown>
        const count = toCount(row.userInteractionCount)
        if (count != null) followerCount = count
      }
      const alternate = typeof entity.alternateName === 'string' ? entity.alternateName : null
      return {
        displayName: cleanText(typeof entity.name === 'string' ? entity.name : null),
        avatarUrl: typeof entity.image === 'string' ? entity.image : null,
        bio: cleanText(typeof entity.description === 'string' ? entity.description : null),
        handle: alternate?.replace(/^@/, '') ?? null,
        followerCount,
      }
    } catch {
      continue
    }
  }
  return empty
}

function readTikTokPublicProfile(
  html: string,
  expectedHandle: string | null | undefined,
): {
  handle: string | null
  displayName: string | null
  avatarUrl: string | null
  bio: string | null
  followerCount: number | null
  followingCount: number | null
  contentCount: number | null
  verified: boolean | null
  profilePublic: boolean | null
} | null {
  const match = html.match(
    /<script[^>]*id=["']__UNIVERSAL_DATA_FOR_REHYDRATION__["'][^>]*>([\s\S]*?)<\/script>/i,
  )
  if (!match?.[1]) return null
  try {
    const data = JSON.parse(match[1]) as unknown
    const found = findTikTokUser(data)
    if (!found) return null
    if (
      expectedHandle &&
      found.handle &&
      found.handle.toLowerCase() !== expectedHandle.toLowerCase()
    ) {
      return null
    }
    return found
  } catch {
    return null
  }
}

function findTikTokUser(value: unknown): {
  handle: string | null
  displayName: string | null
  avatarUrl: string | null
  bio: string | null
  followerCount: number | null
  followingCount: number | null
  contentCount: number | null
  verified: boolean | null
  profilePublic: boolean | null
} | null {
  if (!value || typeof value !== 'object') return null
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findTikTokUser(item)
      if (found) return found
    }
    return null
  }
  const row = value as Record<string, unknown>
  const user = row.user && typeof row.user === 'object' ? (row.user as Record<string, unknown>) : null
  const stats =
    row.stats && typeof row.stats === 'object' ? (row.stats as Record<string, unknown>) : null
  if (user && typeof user.uniqueId === 'string') {
    return {
      handle: user.uniqueId,
      displayName: cleanText(typeof user.nickname === 'string' ? user.nickname : null),
      avatarUrl:
        (typeof user.avatarLarger === 'string' && user.avatarLarger) ||
        (typeof user.avatarMedium === 'string' && user.avatarMedium) ||
        (typeof user.avatarThumb === 'string' && user.avatarThumb) ||
        null,
      bio: cleanText(typeof user.signature === 'string' ? user.signature : null),
      followerCount: toCount(stats?.followerCount),
      followingCount: toCount(stats?.followingCount),
      contentCount: toCount(stats?.videoCount),
      verified: typeof user.verified === 'boolean' ? user.verified : null,
      profilePublic:
        typeof user.privateAccount === 'boolean' ? !user.privateAccount : null,
    }
  }
  for (const nested of Object.values(row)) {
    const found = findTikTokUser(nested)
    if (found) return found
  }
  return null
}

function parseCountFromText(text: string | null, labels: string[]): number | null {
  if (!text) return null
  for (const label of labels) {
    const match = text.match(new RegExp(`([\\d,.]+)\\s*${label}`, 'i'))
    const count = toCount(match?.[1] ?? null)
    if (count != null) return count
  }
  return null
}

function toCount(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.trunc(value)
  if (typeof value !== 'string') return null
  const normalized = value.replace(/,/g, '').trim()
  if (!/^\d+$/.test(normalized)) return null
  return Number(normalized)
}

function cleanText(value: string | null): string | null {
  if (!value) return null
  const text = decodeHtml(value).replace(/\s+/g, ' ').trim()
  return text || null
}

function decodeHtml(value: string): string {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) =>
      String.fromCodePoint(Number.parseInt(hex, 16)),
    )
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(Number(dec)))
}

function safeHttpsUrl(value: string | null): string | null {
  if (!value) return null
  try {
    const url = new URL(value)
    return url.protocol === 'https:' ? url.toString() : null
  } catch {
    return null
  }
}
