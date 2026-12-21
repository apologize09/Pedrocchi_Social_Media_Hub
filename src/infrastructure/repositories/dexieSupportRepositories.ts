import type {
  AssetRepository,
  BrandRepository,
  CampaignRepository,
  CreatorRepository,
  MetricSnapshotRepository,
  TagRepository,
  WorkspaceRepository,
} from '@/application/ports'
import { nowIso } from '@/domain/ids'
import {
  assetSchema,
  brandSchema,
  campaignSchema,
  creatorSchema,
  metricSnapshotSchema,
  tagSchema,
  workspaceSchema,
} from '@/domain/schemas/entities'
import type { PedrocchiDatabase } from '@/infrastructure/database/db'

export function createDexieWorkspaceRepository(db: PedrocchiDatabase): WorkspaceRepository {
  return {
    async getPrimary() {
      const all = await db.workspaces.toArray()
      return all[0] ?? null
    },
    async getById(id) {
      return (await db.workspaces.get(id)) ?? null
    },
    async upsert(workspace) {
      const parsed = workspaceSchema.parse(workspace)
      await db.workspaces.put(parsed)
      return parsed
    },
    async clear() {
      await db.workspaces.clear()
    },
  }
}

export function createDexieBrandRepository(db: PedrocchiDatabase): BrandRepository {
  return {
    async listByWorkspace(workspaceId) {
      return db.brands.where('workspaceId').equals(workspaceId).toArray()
    },
    async getById(id) {
      return (await db.brands.get(id)) ?? null
    },
    async upsert(brand) {
      const parsed = brandSchema.parse(brand)
      await db.brands.put(parsed)
      return parsed
    },
    async clear() {
      await db.brands.clear()
    },
  }
}

export function createDexieMetricSnapshotRepository(
  db: PedrocchiDatabase,
): MetricSnapshotRepository {
  return {
    async listByPost(postId) {
      return db.metricSnapshots.where('postId').equals(postId).toArray()
    },
    async listByBrand(brandId) {
      return db.metricSnapshots.where('brandId').equals(brandId).toArray()
    },
    async create(input) {
      const parsed = metricSnapshotSchema.parse(input)
      await db.metricSnapshots.add(parsed)
      return parsed
    },
    async clear() {
      await db.metricSnapshots.clear()
    },
  }
}

export function createDexieCreatorRepository(db: PedrocchiDatabase): CreatorRepository {
  return {
    async listByBrand(brandId, options) {
      const items = await db.creators.where('brandId').equals(brandId).toArray()
      if (options?.includeDeleted) return items
      return items.filter((creator) => !creator.deletedAt)
    },
    async getById(id) {
      return (await db.creators.get(id)) ?? null
    },
    async upsert(creator) {
      const parsed = creatorSchema.parse(creator)
      await db.creators.put(parsed)
      return parsed
    },
    async softDelete(id) {
      const existing = await db.creators.get(id)
      if (!existing || existing.deletedAt) return
      const deletedAt = nowIso()
      await db.creators.put({
        ...existing,
        deletedAt,
        updatedAt: deletedAt,
      })
    },
    async clear() {
      await db.creators.clear()
    },
  }
}

export function createDexieCampaignRepository(db: PedrocchiDatabase): CampaignRepository {
  return {
    async listByBrand(brandId) {
      return db.campaigns.where('brandId').equals(brandId).toArray()
    },
    async getById(id) {
      return (await db.campaigns.get(id)) ?? null
    },
    async upsert(campaign) {
      const parsed = campaignSchema.parse(campaign)
      await db.campaigns.put(parsed)
      return parsed
    },
    async clear() {
      await db.campaigns.clear()
    },
  }
}

export function createDexieAssetRepository(db: PedrocchiDatabase): AssetRepository {
  return {
    async listByBrand(brandId) {
      return db.assets.where('brandId').equals(brandId).toArray()
    },
    async getById(id) {
      return (await db.assets.get(id)) ?? null
    },
    async upsert(asset) {
      const parsed = assetSchema.parse(asset)
      await db.assets.put(parsed)
      return parsed
    },
    async clear() {
      await db.assets.clear()
    },
  }
}

export function createDexieTagRepository(db: PedrocchiDatabase): TagRepository {
  return {
    async listByBrand(brandId) {
      return db.tags.where('brandId').equals(brandId).toArray()
    },
    async getById(id) {
      return (await db.tags.get(id)) ?? null
    },
    async upsert(tag) {
      const parsed = tagSchema.parse(tag)
      await db.tags.put(parsed)
      return parsed
    },
    async clear() {
      await db.tags.clear()
    },
  }
}
