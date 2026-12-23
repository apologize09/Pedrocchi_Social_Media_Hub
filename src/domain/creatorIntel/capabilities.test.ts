import { describe, expect, it } from 'vitest'

import { declareAllPlatformCapabilities, declarePlatformCapabilities } from './capabilities'

describe('creator intel capabilities', () => {
  it('keeps YouTube public discovery off without an API key', () => {
    const youtube = declarePlatformCapabilities('youtube', { youtubeApiKeyConfigured: false })
    expect(youtube.publicAccountDiscovery).toBe(false)
    expect(youtube.urlImport).toBe(true)
    expect(youtube.fetchAccountProfile).toBe(false)
  })

  it('enables YouTube public discovery only when a key is configured', () => {
    const youtube = declarePlatformCapabilities('youtube', { youtubeApiKeyConfigured: true })
    expect(youtube.publicAccountDiscovery).toBe(true)
  })

  it('never claims public discovery for Instagram, Facebook, or TikTok', () => {
    const platforms = declareAllPlatformCapabilities({ youtubeApiKeyConfigured: true })
    expect(platforms.map((item) => item.platform)).toEqual([
      'youtube',
      'instagram',
      'facebook',
      'tiktok',
    ])
    for (const item of platforms.filter((entry) => entry.platform !== 'youtube')) {
      expect(item.publicAccountDiscovery).toBe(false)
      expect(item.requiresOauth).toBe(true)
      expect(item.fetchContentList).toBe(false)
    }
  })
})
