import { describe, expect, it } from 'vitest'

import { parsePublicWorksHtml, publicWorksListingUrl } from './publicWorks'
import { parseCreatorIntelUrl } from './urlSafety'

describe('public works parser', () => {
  it('reads YouTube public videos from lockup view models', () => {
    const parsed = parseCreatorIntelUrl('https://www.youtube.com/@mkbhd', 'youtube')
    expect(publicWorksListingUrl(parsed)).toBe('https://youtube.com/@mkbhd/videos')
    const snapshot = parsePublicWorksHtml({
      parsed,
      listingUrl: publicWorksListingUrl(parsed),
      finalUrl: publicWorksListingUrl(parsed),
      fetchedAt: '2026-12-24T08:00:00.000Z',
      html: `
        <script>
          var ytInitialData = {"contents":{"lockupViewModel":{"contentId":"UuPoIBXOttw","contentType":"LOCKUP_CONTENT_TYPE_VIDEO","metadata":{"lockupMetadataViewModel":{"title":{"content":"OnePlus 16 Review"},"metadata":{"contentMetadataViewModel":{"metadataRows":[{"metadataParts":[{"text":{"content":"1.3M"},"accessibilityLabel":"1.3 million views"},{"text":{"content":"10h ago"},"accessibilityLabel":"10 hours ago"}]}]}}}},"contentImage":{"thumbnailViewModel":{"image":{"sources":[{"url":"https://i.ytimg.com/vi/UuPoIBXOttw/hq720.jpg"}]},"overlays":[{"thumbnailBottomOverlayViewModel":{"badges":[{"thumbnailBadgeViewModel":{"text":"7:47"}}]}}]}}}}};
        </script>
      `,
    })
    expect(snapshot.fetchStatus).toBe('ok')
    expect(snapshot.items).toHaveLength(1)
    expect(snapshot.items[0]?.title).toBe('OnePlus 16 Review')
    expect(snapshot.items[0]?.permalink).toBe('https://www.youtube.com/watch?v=UuPoIBXOttw')
    expect(snapshot.items[0]?.views).toBe(1_300_000)
    expect(snapshot.items[0]?.publishedAt).toBe('2026-12-23T22:00:00.000Z')
    expect(snapshot.items[0]?.durationSeconds).toBe(467)
  })

  it('reads TikTok public works when the page payload includes itemList', () => {
    const parsed = parseCreatorIntelUrl('https://www.tiktok.com/@tiktok', 'tiktok')
    const snapshot = parsePublicWorksHtml({
      parsed,
      listingUrl: parsed.profileUrl,
      finalUrl: parsed.profileUrl,
      html: `
        <script id="__UNIVERSAL_DATA_FOR_REHYDRATION__">
          {"__DEFAULT_SCOPE__":{"webapp.user-detail":{"userInfo":{"user":{"uniqueId":"tiktok"},"stats":{"videoCount":1},"itemList":[{"id":"7123","desc":"Public clip","createTime":1767225600,"stats":{"playCount":90,"diggCount":8,"commentCount":2},"video":{"duration":12,"cover":"https://example.com/cover.jpg"}}]}}}}
        </script>
      `,
    })
    expect(snapshot.items[0]?.title).toBe('Public clip')
    expect(snapshot.items[0]?.views).toBe(90)
    expect(snapshot.items[0]?.likes).toBe(8)
    expect(snapshot.items[0]?.permalink).toBe('https://www.tiktok.com/@tiktok/video/7123')
  })

  it('marks login walls and keeps works empty', () => {
    const parsed = parseCreatorIntelUrl('https://www.instagram.com/instagram', 'instagram')
    const snapshot = parsePublicWorksHtml({
      parsed,
      listingUrl: parsed.profileUrl,
      finalUrl: 'https://www.instagram.com/accounts/login/',
      html: '<title>Login • Instagram</title>',
    })
    expect(snapshot.fetchStatus).toBe('login_required')
    expect(snapshot.items).toHaveLength(0)
  })

  it('reads Facebook public posts when the page includes post ids', () => {
    const parsed = parseCreatorIntelUrl('https://www.facebook.com/facebook', 'facebook')
    const snapshot = parsePublicWorksHtml({
      parsed,
      listingUrl: parsed.profileUrl,
      finalUrl: parsed.profileUrl,
      html: `
        <title>Facebook</title>
        {"post_id":"1770638645108148","creation_time":1798055712,"message":{"text":"Public reel"},"url":"https:\\/\\/www.facebook.com\\/reel\\/4804671706432981\\/","video_view_count":1200,"reaction_count":{"count":44}}
      `,
    })
    expect(snapshot.items[0]?.platformContentId).toBe('1770638645108148')
    expect(snapshot.items[0]?.title).toBe('Public reel')
    expect(snapshot.items[0]?.views).toBe(1200)
    expect(snapshot.items[0]?.likes).toBe(44)
    expect(snapshot.items[0]?.permalink).toContain('facebook.com/reel/4804671706432981')
  })
})
