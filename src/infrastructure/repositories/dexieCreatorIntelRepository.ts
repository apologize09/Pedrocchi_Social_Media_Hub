import type { CreatorIntelWritePort } from '@/application/ports'

export const CREATOR_INTEL_DEXIE_ERROR =
  'Creator intelligence writes require the local SQLite API. Dexie mode cannot store intelligence records.'

export function createDexieCreatorIntelRepository(): CreatorIntelWritePort {
  return {
    async createPlatformAccount() {
      throw new Error(CREATOR_INTEL_DEXIE_ERROR)
    },
  }
}
