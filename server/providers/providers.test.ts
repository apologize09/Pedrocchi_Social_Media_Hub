import { afterEach, describe, expect, it, vi } from 'vitest'

import { listCreatorPlatformProviders } from './registry.ts'

describe('creator platform providers', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    delete process.env.YOUTUBE_API_KEY
  })

  it('does not call the network when a capability is unavailable', async () => {
    delete process.env.YOUTUBE_API_KEY
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    const ctx = { workspaceId: 'ws', brandId: 'brand' }

    for (const provider of listCreatorPlatformProviders()) {
      const discovered = await provider.discoverAccounts('acme', {}, ctx)
      expect(discovered.ok).toBe(false)
      expect(discovered.errorCode).toBe('UNAVAILABLE')
      const profile = await provider.fetchAccountProfile({ platformUserId: 'id' }, ctx)
      expect(profile.ok).toBe(false)
      const imported = await provider.importFromUrl(
        provider.platform === 'youtube'
          ? 'https://www.youtube.com/@demo'
          : provider.platform === 'instagram'
            ? 'https://www.instagram.com/demo'
            : provider.platform === 'facebook'
              ? 'https://www.facebook.com/demo'
              : 'https://www.tiktok.com/@demo',
        ctx,
      )
      expect(imported.ok).toBe(true)
    }

    expect(fetchSpy).not.toHaveBeenCalled()
  })
})
