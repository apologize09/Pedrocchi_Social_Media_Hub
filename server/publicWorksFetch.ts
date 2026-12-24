import {
  emptyPublicWorks,
  parsePublicWorksHtml,
  publicWorksListingUrl,
  publicWorksListingUrls,
  type PublicWorkItem,
  type PublicWorksSnapshot,
} from '../src/domain/creatorIntel/publicWorks.ts'
import {
  parseCreatorIntelUrl,
  type ParsedCreatorUrl,
} from '../src/domain/creatorIntel/urlSafety.ts'
import type { IntelPlatform } from '../src/domain/creatorIntel/types.ts'
import { detectPlatformFromHost } from '../src/domain/creatorIntel/urlSafety.ts'
import { fetchPublicHtml } from './publicProfileFetch.ts'

export async function fetchPublicCreatorWorks(input: {
  platform: IntelPlatform
  profileUrl?: string | null
  handle?: string | null
  platformUserId: string
}): Promise<PublicWorksSnapshot> {
  const parsed = resolveAccountUrl(input)
  const listingUrls = publicWorksListingUrls(parsed)
  const listingUrl = listingUrls[0] ?? publicWorksListingUrl(parsed)
  try {
    const snapshots: PublicWorksSnapshot[] = []
    for (const url of listingUrls) {
      snapshots.push(await fetchListingSnapshot(parsed, url))
    }
    return mergePublicWorks(parsed, listingUrl, snapshots)
  } catch (error) {
    return emptyPublicWorks(
      parsed,
      listingUrl,
      'failed',
      error instanceof Error ? error.message : 'Public works fetch failed',
    )
  }
}

async function fetchListingSnapshot(
  parsed: ParsedCreatorUrl,
  listingUrl: string,
): Promise<PublicWorksSnapshot> {
  try {
    let page = await fetchListingPage(listingUrl)
    let snapshot = parsePublicWorksHtml({
      parsed,
      listingUrl,
      finalUrl: page.finalUrl,
      html: page.html,
    })
    if (shouldRenderPublicPage(parsed.platform, snapshot)) {
      const rendered = await fetchRenderedPublicHtml(listingUrl)
      if (rendered) {
        page = rendered
        snapshot = parsePublicWorksHtml({
          parsed,
          listingUrl,
          finalUrl: page.finalUrl,
          html: page.html,
        })
      }
    }
    return snapshot
  } catch (error) {
    return emptyPublicWorks(
      parsed,
      listingUrl,
      'failed',
      error instanceof Error ? error.message : 'Public works fetch failed',
    )
  }
}

function mergePublicWorks(
  parsed: ParsedCreatorUrl,
  listingUrl: string,
  snapshots: PublicWorksSnapshot[],
): PublicWorksSnapshot {
  const items: PublicWorkItem[] = []
  const seen = new Set<string>()
  for (const snapshot of snapshots) {
    for (const item of snapshot.items) {
      if (seen.has(item.platformContentId)) continue
      seen.add(item.platformContentId)
      items.push(item)
    }
  }
  if (items.length > 0) {
    const failed = snapshots.find((snapshot) => snapshot.items.length === 0 && snapshot.fetchStatus !== 'ok')
    return {
      platform: parsed.platform,
      profileUrl: parsed.profileUrl,
      listingUrl,
      items,
      fetchStatus: items.some((item) => item.title && item.permalink) ? 'ok' : 'partial',
      fetchedAt: snapshots[0]?.fetchedAt ?? new Date().toISOString(),
      source: 'public_page',
      failureReason: failed?.failureReason ?? null,
    }
  }
  const login = snapshots.find((snapshot) => snapshot.fetchStatus === 'login_required')
  if (login) return login
  const readable = snapshots.find((snapshot) => snapshot.fetchStatus === 'ok')
  if (readable) return readable
  return snapshots.find((snapshot) => snapshot.fetchStatus === 'failed') ?? snapshots[0] ?? emptyPublicWorks(
    parsed,
    listingUrl,
    'failed',
    'Public works fetch failed',
  )
}

function resolveAccountUrl(input: {
  platform: IntelPlatform
  profileUrl?: string | null
  handle?: string | null
  platformUserId: string
}): ParsedCreatorUrl {
  if (input.profileUrl) {
    try {
      const parsed = parseCreatorIntelUrl(input.profileUrl, input.platform)
      if (parsed.kind === 'account') return parsed
    } catch {
      // Fall through to a constructed public profile URL.
    }
  }
  const handle = input.handle?.replace(/^@/, '') || null
  const profileUrl =
    input.platform === 'youtube'
      ? handle
        ? `https://www.youtube.com/@${handle}`
        : `https://www.youtube.com/channel/${input.platformUserId}`
      : input.platform === 'tiktok'
        ? `https://www.tiktok.com/@${handle ?? input.platformUserId}`
        : input.platform === 'instagram'
          ? `https://www.instagram.com/${handle ?? input.platformUserId}`
          : `https://www.facebook.com/${handle ?? input.platformUserId}`
  return parseCreatorIntelUrl(profileUrl, input.platform)
}

async function fetchListingPage(listingUrl: string): Promise<{ finalUrl: string; html: string }> {
  try {
    return await fetchPublicHtml(listingUrl)
  } catch (error) {
    const rendered = await fetchRenderedPublicHtml(listingUrl)
    if (rendered) return rendered
    throw error
  }
}

function shouldRenderPublicPage(platform: IntelPlatform, snapshot: PublicWorksSnapshot): boolean {
  return platform === 'facebook' && snapshot.items.length === 0 && snapshot.fetchStatus !== 'login_required'
}

async function fetchRenderedPublicHtml(
  listingUrl: string,
): Promise<{ finalUrl: string; html: string } | null> {
  try {
    const playwright = await import('playwright')
    const browser = await playwright.chromium.launch({ headless: true })
    try {
      const page = await browser.newPage({
        userAgent:
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        locale: 'en-US',
      })
      await page.goto(listingUrl, { waitUntil: 'domcontentloaded', timeout: 20_000 })
      await page.waitForTimeout(4000)
      const finalUrl = page.url()
      const parsed = new URL(finalUrl)
      if (parsed.protocol !== 'https:' || !detectPlatformFromHost(parsed.hostname)) return null
      return { finalUrl, html: await page.content() }
    } finally {
      await browser.close()
    }
  } catch {
    return null
  }
}
