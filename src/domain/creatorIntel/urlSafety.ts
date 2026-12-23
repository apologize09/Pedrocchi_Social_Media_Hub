import type { IntelPlatform } from './types'

export interface ParsedCreatorUrl {
  platform: IntelPlatform
  kind: 'account' | 'content'
  idOrHandle: string
  platformUserId?: string
  handle?: string
  profileUrl: string
  contentId?: string
}

export class CreatorIntelUrlError extends Error {
  readonly code = 'INVALID_URL' as const

  constructor(message: string) {
    super(message)
  }
}

const PLATFORM_HOSTS: Record<IntelPlatform, readonly string[]> = {
  youtube: ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be'],
  instagram: ['instagram.com', 'www.instagram.com'],
  facebook: ['facebook.com', 'www.facebook.com', 'fb.com', 'www.fb.com'],
  tiktok: ['tiktok.com', 'www.tiktok.com', 'vm.tiktok.com'],
}

const TRACKING_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'fbclid',
  'gclid',
  'igshid',
  'si',
  'feature',
  'pp',
])

function isIpLiteral(hostname: string): boolean {
  return /^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname) || hostname.includes(':')
}

function isPrivateHost(hostname: string): boolean {
  return (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname === '0.0.0.0'
  )
}

export function detectPlatformFromHost(hostname: string): IntelPlatform | null {
  const host = hostname.toLowerCase()
  for (const [platform, hosts] of Object.entries(PLATFORM_HOSTS) as Array<
    [IntelPlatform, readonly string[]]
  >) {
    if (hosts.includes(host)) return platform
  }
  return null
}

function assertSafeUrl(raw: string): URL {
  let parsed: URL
  try {
    parsed = new URL(raw)
  } catch {
    throw new CreatorIntelUrlError('URL is invalid')
  }
  if (parsed.protocol !== 'https:') {
    throw new CreatorIntelUrlError('Only https URLs are allowed')
  }
  if (parsed.username || parsed.password) {
    throw new CreatorIntelUrlError('URLs with user info are not allowed')
  }
  const hostname = parsed.hostname.toLowerCase()
  if (isIpLiteral(hostname) || isPrivateHost(hostname)) {
    throw new CreatorIntelUrlError('Local or IP hosts are not allowed')
  }
  if (!detectPlatformFromHost(hostname)) {
    throw new CreatorIntelUrlError('Host is not on the platform allowlist')
  }
  return parsed
}

function normalizeUrl(parsed: URL, keepParams: string[] = []): string {
  const next = new URL(parsed.toString())
  next.hash = ''
  next.hostname = next.hostname.toLowerCase()
  if (next.port === '443') next.port = ''
  const kept = new URLSearchParams()
  for (const key of keepParams) {
    const value = next.searchParams.get(key)
    if (value) kept.set(key, value)
  }
  next.search = kept.toString()
  let href = next.toString()
  if (href.endsWith('/') && next.pathname !== '/') href = href.slice(0, -1)
  return href.replace(/^https:\/\/www\./, 'https://')
}

function pathParts(parsed: URL): string[] {
  return parsed.pathname.split('/').filter(Boolean)
}

function parseYouTube(parsed: URL): ParsedCreatorUrl {
  const host = parsed.hostname.toLowerCase()
  const parts = pathParts(parsed)
  if (host === 'youtu.be') {
    const contentId = parts[0]
    if (!contentId) throw new CreatorIntelUrlError('YouTube video URL is missing an id')
    return {
      platform: 'youtube',
      kind: 'content',
      idOrHandle: contentId,
      contentId,
      profileUrl: normalizeUrl(parsed),
    }
  }
  if (parts[0] === 'watch') {
    const contentId = parsed.searchParams.get('v')
    if (!contentId) throw new CreatorIntelUrlError('YouTube watch URL is missing v')
    return {
      platform: 'youtube',
      kind: 'content',
      idOrHandle: contentId,
      contentId,
      profileUrl: normalizeUrl(parsed, ['v']),
    }
  }
  if (parts[0] === 'shorts' && parts[1]) {
    return {
      platform: 'youtube',
      kind: 'content',
      idOrHandle: parts[1],
      contentId: parts[1],
      profileUrl: normalizeUrl(parsed),
    }
  }
  if (parts[0] === 'channel' && parts[1]) {
    return {
      platform: 'youtube',
      kind: 'account',
      idOrHandle: parts[1],
      platformUserId: parts[1],
      profileUrl: normalizeUrl(parsed),
    }
  }
  if (parts[0]?.startsWith('@')) {
    const handle = parts[0].slice(1)
    if (!handle) throw new CreatorIntelUrlError('YouTube handle is empty')
    return {
      platform: 'youtube',
      kind: 'account',
      idOrHandle: handle,
      handle,
      platformUserId: handle.toLowerCase(),
      profileUrl: normalizeUrl(parsed),
    }
  }
  if ((parts[0] === 'c' || parts[0] === 'user') && parts[1]) {
    return {
      platform: 'youtube',
      kind: 'account',
      idOrHandle: parts[1],
      handle: parts[1],
      platformUserId: parts[1].toLowerCase(),
      profileUrl: normalizeUrl(parsed),
    }
  }
  throw new CreatorIntelUrlError('YouTube URL is not a supported channel or video URL')
}

function parseInstagram(parsed: URL): ParsedCreatorUrl {
  const parts = pathParts(parsed)
  if (parts[0] === 'p' || parts[0] === 'reel' || parts[0] === 'reels' || parts[0] === 'tv') {
    const contentId = parts[1]
    if (!contentId) throw new CreatorIntelUrlError('Instagram content URL is missing an id')
    return {
      platform: 'instagram',
      kind: 'content',
      idOrHandle: contentId,
      contentId,
      profileUrl: normalizeUrl(parsed),
    }
  }
  const handle = parts[0]
  if (!handle || ['stories', 'explore', 'accounts'].includes(handle)) {
    throw new CreatorIntelUrlError('Instagram URL is not a supported profile URL')
  }
  return {
    platform: 'instagram',
    kind: 'account',
    idOrHandle: handle,
    handle,
    platformUserId: handle.toLowerCase(),
    profileUrl: normalizeUrl(parsed),
  }
}

function parseFacebook(parsed: URL): ParsedCreatorUrl {
  const parts = pathParts(parsed)
  if (parts[0] === 'watch') {
    const contentId = parsed.searchParams.get('v')
    if (!contentId) throw new CreatorIntelUrlError('Facebook watch URL is missing v')
    return {
      platform: 'facebook',
      kind: 'content',
      idOrHandle: contentId,
      contentId,
      profileUrl: normalizeUrl(parsed, ['v']),
    }
  }
  if (parsed.pathname.includes('/posts/') || parts[0] === 'reel') {
    const contentId = parts.at(-1)
    if (!contentId || contentId === 'posts' || contentId === 'reel') {
      throw new CreatorIntelUrlError('Facebook content URL is missing an id')
    }
    const pageHandle = parts[0] !== 'reel' && parts[0] !== 'watch' ? parts[0] : undefined
    return {
      platform: 'facebook',
      kind: 'content',
      idOrHandle: contentId,
      contentId,
      handle: pageHandle,
      platformUserId: pageHandle?.toLowerCase(),
      profileUrl: normalizeUrl(parsed),
    }
  }
  if (parts[0] === 'profile.php') {
    const id = parsed.searchParams.get('id')
    if (!id) throw new CreatorIntelUrlError('Facebook profile URL is missing id')
    return {
      platform: 'facebook',
      kind: 'account',
      idOrHandle: id,
      platformUserId: id,
      profileUrl: normalizeUrl(parsed, ['id']),
    }
  }
  const handle = parts[0]
  if (!handle || ['share', 'groups', 'events', 'login'].includes(handle)) {
    throw new CreatorIntelUrlError('Facebook URL is not a supported Page URL')
  }
  return {
    platform: 'facebook',
    kind: 'account',
    idOrHandle: handle,
    handle,
    platformUserId: handle.toLowerCase(),
    profileUrl: normalizeUrl(parsed),
  }
}

function parseTikTok(parsed: URL): ParsedCreatorUrl {
  const host = parsed.hostname.toLowerCase()
  if (host === 'vm.tiktok.com') {
    throw new CreatorIntelUrlError('TikTok short links cannot be resolved without a network request')
  }
  const parts = pathParts(parsed)
  if (parts[0]?.startsWith('@') && parts[1] === 'video' && parts[2]) {
    const handle = parts[0].slice(1)
    if (!handle) throw new CreatorIntelUrlError('TikTok handle is empty')
    return {
      platform: 'tiktok',
      kind: 'content',
      idOrHandle: parts[2],
      handle,
      platformUserId: handle.toLowerCase(),
      contentId: parts[2],
      profileUrl: normalizeUrl(parsed),
    }
  }
  if (parts[0]?.startsWith('@')) {
    const handle = parts[0].slice(1)
    if (!handle) throw new CreatorIntelUrlError('TikTok handle is empty')
    return {
      platform: 'tiktok',
      kind: 'account',
      idOrHandle: handle,
      handle,
      platformUserId: handle.toLowerCase(),
      profileUrl: normalizeUrl(parsed),
    }
  }
  throw new CreatorIntelUrlError('TikTok URL is not a supported profile or video URL')
}

export function parseCreatorIntelUrl(raw: string, expectedPlatform?: IntelPlatform): ParsedCreatorUrl {
  const parsed = assertSafeUrl(raw.trim())
  const platform = detectPlatformFromHost(parsed.hostname)
  if (!platform) throw new CreatorIntelUrlError('Host is not on the platform allowlist')
  if (expectedPlatform && expectedPlatform !== platform) {
    throw new CreatorIntelUrlError('URL platform does not match the requested platform')
  }
  if (platform === 'youtube') return parseYouTube(parsed)
  if (platform === 'instagram') return parseInstagram(parsed)
  if (platform === 'facebook') return parseFacebook(parsed)
  return parseTikTok(parsed)
}

export function candidateDedupeKey(parsed: ParsedCreatorUrl): string {
  if (parsed.platformUserId) return `uid:${parsed.platformUserId}`
  return `url:${parsed.profileUrl}`
}

export function resourceTypeForPlatform(platform: IntelPlatform): string {
  if (platform === 'youtube') return 'youtube_channel'
  if (platform === 'facebook') return 'facebook_page'
  if (platform === 'instagram') return 'instagram_professional'
  return 'tiktok_user'
}

export function stripTrackingParams(raw: string): string {
  const parsed = new URL(raw)
  for (const key of [...parsed.searchParams.keys()]) {
    if (TRACKING_PARAMS.has(key)) parsed.searchParams.delete(key)
  }
  return parsed.toString()
}
