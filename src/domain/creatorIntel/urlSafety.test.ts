import { describe, expect, it } from 'vitest'

import { candidateDedupeKey, parseCreatorIntelUrl } from './urlSafety'

describe('creator intel URL safety', () => {
  it('parses supported account URLs without fetching', () => {
    expect(parseCreatorIntelUrl('https://www.youtube.com/channel/UCabcdefghijklmnopqrstuv')).toMatchObject({
      platform: 'youtube',
      kind: 'account',
      platformUserId: 'UCabcdefghijklmnopqrstuv',
    })
    expect(parseCreatorIntelUrl('https://www.instagram.com/pedrocchi/')).toMatchObject({
      platform: 'instagram',
      handle: 'pedrocchi',
    })
    expect(parseCreatorIntelUrl('https://www.facebook.com/pedrocchi.page')).toMatchObject({
      platform: 'facebook',
      handle: 'pedrocchi.page',
    })
    expect(parseCreatorIntelUrl('https://www.tiktok.com/@pedrocchi')).toMatchObject({
      platform: 'tiktok',
      handle: 'pedrocchi',
    })
  })

  it('rejects http, javascript, and unknown hosts', () => {
    expect(() => parseCreatorIntelUrl('http://www.youtube.com/@demo')).toThrow(/https/)
    expect(() => parseCreatorIntelUrl('javascript:alert(1)')).toThrow()
    expect(() => parseCreatorIntelUrl('https://evil.example/youtube.com')).toThrow(/allowlist/)
    expect(() => parseCreatorIntelUrl('https://user:pass@www.youtube.com/@demo')).toThrow(/user info/)
    expect(() => parseCreatorIntelUrl('https://127.0.0.1/@demo')).toThrow(/IP|allowlist/)
    expect(() => parseCreatorIntelUrl('https://vm.tiktok.com/ZMabcdef/')).toThrow(/short links/)
  })

  it('keeps identifying query params and parses content URLs', () => {
    expect(parseCreatorIntelUrl('https://www.youtube.com/watch?v=dQw4w9wgXcQ&utm_source=x')).toMatchObject({
      kind: 'content',
      contentId: 'dQw4w9wgXcQ',
      profileUrl: 'https://youtube.com/watch?v=dQw4w9wgXcQ',
    })
    expect(parseCreatorIntelUrl('https://www.facebook.com/watch?v=12345')).toMatchObject({
      kind: 'content',
      contentId: '12345',
    })
    expect(parseCreatorIntelUrl('https://www.tiktok.com/@pedrocchi/video/721234')).toMatchObject({
      kind: 'content',
      platformUserId: 'pedrocchi',
      contentId: '721234',
    })
  })

  it('builds a stable dedupe key from platform user id or normalized URL', () => {
    const parsed = parseCreatorIntelUrl('https://www.youtube.com/@DemoHandle')
    expect(candidateDedupeKey(parsed)).toBe('uid:demohandle')
  })
})
