import {
  emptyPublicProfile,
  parsePublicProfileHtml,
  type PublicProfileSnapshot,
} from '../src/domain/creatorIntel/publicProfile.ts'
import {
  detectPlatformFromHost,
  parseCreatorIntelUrl,
  type ParsedCreatorUrl,
} from '../src/domain/creatorIntel/urlSafety.ts'

const MAX_BYTES = 4_000_000
const MAX_REDIRECTS = 5
const FETCH_TIMEOUT_MS = 12_000

export async function fetchPublicCreatorProfile(url: string): Promise<{
  parsed: ParsedCreatorUrl
  profile: PublicProfileSnapshot
}> {
  const parsed = parseCreatorIntelUrl(url)
  if (parsed.kind !== 'account' || !parsed.platformUserId) {
    throw new Error('URL is not a platform profile URL')
  }

  try {
    const page = await fetchPublicHtml(parsed.profileUrl)
    return {
      parsed,
      profile: parsePublicProfileHtml({
        parsed,
        html: page.html,
        finalUrl: page.finalUrl,
      }),
    }
  } catch (error) {
    return {
      parsed,
      profile: emptyPublicProfile(
        parsed,
        'failed',
        error instanceof Error ? error.message : 'Public profile fetch failed',
      ),
    }
  }
}

export async function fetchPublicHtml(startUrl: string): Promise<{ finalUrl: string; html: string }> {
  let current = startUrl
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const response = await fetch(current, {
      method: 'GET',
      redirect: 'manual',
      headers: {
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'en-US,en;q=0.8',
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    })

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location')
      if (!location) throw new Error('Public profile redirect is missing a location')
      const next = new URL(location, current)
      assertPublicProfileUrl(next)
      if (isLoginUrl(next)) {
        return { finalUrl: next.toString(), html: '<title>Login</title>' }
      }
      current = next.toString()
      continue
    }

    if (!response.ok) {
      throw new Error(`Public profile request failed with ${response.status}`)
    }

    const finalUrl = response.url || current
    assertPublicProfileUrl(new URL(finalUrl))
    const buffer = Buffer.from(await response.arrayBuffer())
    if (buffer.byteLength > MAX_BYTES) {
      throw new Error('Public profile response is too large')
    }
    return { finalUrl, html: buffer.toString('utf8') }
  }
  throw new Error('Public profile redirected too many times')
}

function isLoginUrl(url: URL): boolean {
  const path = url.pathname.toLowerCase()
  return path.includes('/login') || path.includes('/accounts/login')
}

function assertPublicProfileUrl(url: URL) {
  if (url.protocol !== 'https:') {
    throw new Error('Public profile URL must stay on https')
  }
  if (url.username || url.password) {
    throw new Error('Public profile URL must not include credentials')
  }
  if (!detectPlatformFromHost(url.hostname)) {
    throw new Error('Public profile redirected off the platform allowlist')
  }
}
