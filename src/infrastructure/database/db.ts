import Dexie, { type EntityTable } from 'dexie'

import type {
  Asset,
  Brand,
  Campaign,
  Creator,
  MetricSnapshot,
  Post,
  Tag,
  Workspace,
} from '@/domain/entities'

export const DB_NAME = 'pedrocchi-social-media-hub'
export const DB_VERSION = 1

export class PedrocchiDatabase extends Dexie {
  workspaces!: EntityTable<Workspace, 'id'>
  brands!: EntityTable<Brand, 'id'>
  posts!: EntityTable<Post, 'id'>
  metricSnapshots!: EntityTable<MetricSnapshot, 'id'>
  creators!: EntityTable<Creator, 'id'>
  campaigns!: EntityTable<Campaign, 'id'>
  assets!: EntityTable<Asset, 'id'>
  tags!: EntityTable<Tag, 'id'>

  constructor(name = DB_NAME) {
    super(name)

    this.version(DB_VERSION).stores({
      workspaces: 'id, name, updatedAt',
      brands: 'id, workspaceId, name, updatedAt',
      posts:
        'id, workspaceId, brandId, platform, status, scheduledAt, publishedAt, creatorId, campaignId, updatedAt, deletedAt, title',
      metricSnapshots: 'id, workspaceId, brandId, postId, platform, metricKey, capturedAt, source',
      creators: 'id, workspaceId, brandId, name, deletedAt, updatedAt',
      campaigns: 'id, workspaceId, brandId, name, status, updatedAt',
      assets: 'id, workspaceId, brandId, name, type, source, createdAt',
      tags: 'id, workspaceId, brandId, name',
    })
  }
}

let dbSingleton: PedrocchiDatabase | null = null

export function getDatabase(name = DB_NAME): PedrocchiDatabase {
  if (!dbSingleton || dbSingleton.name !== name) {
    dbSingleton = new PedrocchiDatabase(name)
  }
  return dbSingleton
}

export async function resetDatabaseForTests(name = DB_NAME): Promise<PedrocchiDatabase> {
  if (dbSingleton) {
    dbSingleton.close()
    dbSingleton = null
  }
  await Dexie.delete(name)
  return getDatabase(name)
}

/** Close the singleton connection without deleting IndexedDB data (test reopen). */
export function closeDatabaseForTests(): void {
  if (dbSingleton) {
    dbSingleton.close()
    dbSingleton = null
  }
}
