import type { AppRepositories } from '@/application/ports'
import { getDatabase, type PedrocchiDatabase } from '@/infrastructure/database/db'
import { createDexieBackupRepository } from '@/infrastructure/repositories/dexieBackupRepository'
import { createDexiePostRepository } from '@/infrastructure/repositories/dexiePostRepository'
import {
  createDexieAssetRepository,
  createDexieBrandRepository,
  createDexieCampaignRepository,
  createDexieCreatorRepository,
  createDexieMetricSnapshotRepository,
  createDexieTagRepository,
  createDexieWorkspaceRepository,
} from '@/infrastructure/repositories/dexieSupportRepositories'

export function createLocalRepositories(db: PedrocchiDatabase = getDatabase()): AppRepositories {
  return {
    workspaces: createDexieWorkspaceRepository(db),
    brands: createDexieBrandRepository(db),
    posts: createDexiePostRepository(db),
    metricSnapshots: createDexieMetricSnapshotRepository(db),
    creators: createDexieCreatorRepository(db),
    campaigns: createDexieCampaignRepository(db),
    assets: createDexieAssetRepository(db),
    tags: createDexieTagRepository(db),
    backup: createDexieBackupRepository(db),
  }
}
