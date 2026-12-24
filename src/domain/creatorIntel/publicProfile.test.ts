import { describe, expect, it } from 'vitest'

import { parsePublicProfileHtml } from './publicProfile'
import { parseCreatorIntelUrl } from './urlSafety'

describe('public profile parser', () => {
  it('reads YouTube public homepage fields from Open Graph and JSON-LD', () => {
    const parsed = parseCreatorIntelUrl('https://www.youtube.com/@mkbhd', 'youtube')
    const profile = parsePublicProfileHtml({
      parsed,
      finalUrl: parsed.profileUrl,
      html: `
        <html><head>
          <meta property="og:title" content="Marques Brownlee">
          <meta property="og:image" content="https://example.com/avatar.png">
          <meta property="og:description" content="Quality Tech Videos">
          <script type="application/ld+json">
            {"@type":"ProfilePage","mainEntity":{"name":"Marques Brownlee","alternateName":"@mkbhd","image":"https://example.com/avatar.png","description":"Quality Tech Videos","interactionStatistic":[{"userInteractionCount":"21500000"}]}}
          </script>
        </head></html>
      `,
    })
    expect(profile.displayName).toBe('Marques Brownlee')
    expect(profile.bio).toBe('Quality Tech Videos')
    expect(profile.avatarUrl).toBe('https://example.com/avatar.png')
    expect(profile.followerCount).toBe(21500000)
    expect(profile.fetchStatus).toBe('partial')
  })

  it('reads TikTok public homepage fields from the public page payload', () => {
    const parsed = parseCreatorIntelUrl('https://www.tiktok.com/@tiktok', 'tiktok')
    const profile = parsePublicProfileHtml({
      parsed,
      finalUrl: parsed.profileUrl,
      html: `
        <script id="__UNIVERSAL_DATA_FOR_REHYDRATION__">
          {"__DEFAULT_SCOPE__":{"webapp.user-detail":{"userInfo":{"user":{"uniqueId":"tiktok","nickname":"TikTok","signature":"Make Your Day","verified":true,"privateAccount":false,"avatarLarger":"https://example.com/tiktok.png"},"stats":{"followerCount":98,"followingCount":2,"videoCount":15}}}}}
        </script>
      `,
    })
    expect(profile.displayName).toBe('TikTok')
    expect(profile.bio).toBe('Make Your Day')
    expect(profile.followerCount).toBe(98)
    expect(profile.followingCount).toBe(2)
    expect(profile.contentCount).toBe(15)
    expect(profile.verified).toBe(true)
    expect(profile.fetchStatus).toBe('ok')
  })

  it('marks a login wall without inventing profile fields', () => {
    const parsed = parseCreatorIntelUrl('https://www.instagram.com/instagram/', 'instagram')
    const profile = parsePublicProfileHtml({
      parsed,
      finalUrl: 'https://www.instagram.com/accounts/login/',
      html: '<html><head><title>Login • Instagram</title></head></html>',
    })
    expect(profile.fetchStatus).toBe('login_required')
    expect(profile.displayName).toBeNull()
    expect(profile.missingFields).toContain('displayName')
  })
})
