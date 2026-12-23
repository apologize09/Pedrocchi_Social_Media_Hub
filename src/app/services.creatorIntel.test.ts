import { describe, expect, it } from 'vitest'

import { getCreatorIntelWritePort, resetLocalRepositories } from '@/app/services'
import { CREATOR_INTEL_DEXIE_ERROR } from '@/infrastructure/repositories/dexieCreatorIntelRepository'

describe('creator intel Dexie gate', () => {
  it('rejects intelligence writes while the app is on Dexie', async () => {
    resetLocalRepositories()
    await expect(
      getCreatorIntelWritePort().createPlatformAccount({
        workspaceId: 'ws',
        brandId: 'brand',
        creatorId: 'creator',
        platform: 'youtube',
        platformUserId: 'UC1',
      }),
    ).rejects.toThrow(CREATOR_INTEL_DEXIE_ERROR)
  })
})
