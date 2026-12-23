import { afterEach, describe, expect, it, vi } from 'vitest'

import { listCreatorPlatformProviders } from './registry.ts'

describe('creator platform providers', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    delete process.env.YOUTUBE_API_KEY
  })

  it('does not call the network when a capability is unavailable', async () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    const ctx = { workspaceId: 'ws', brandId: 'brand' }

    for (const provider of listCreatorPlatformProviders()) {
      const discovered = await provider.discoverAccounts('acme', {}, ctx)
      expect(discovered.ok).toBe(false)
      expect(discovered.errorCode).toBe('UNAVAILABLE')
      const profile = await provider.fetchAccountProfile({ platformUserId: 'id' }, ctx)
      expect(profile.ok).toBe(false)
    }

    expect(fetchSpy).not.toHaveBeenCalled()
  })
})
