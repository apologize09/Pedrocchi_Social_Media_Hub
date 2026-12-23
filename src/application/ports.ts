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
import type { CreatorIntelCapabilitiesResponse } from '@/domain/creatorIntel/types'
import type { BackupRecords } from '@/domain/schemas/entities'

export interface PaginatedResult<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
}

export interface PostListQuery {
  workspaceId: string
  brandId?: string
  includeDeleted?: boolean
  page?: number
  pageSize?: number
  status?: Post['status']
  platform?: Post['platform']
  search?: string
}

export type CreatePostInput = Omit<Post, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt'> & {
  id?: string
}

export type UpdatePostInput = Partial<
  Omit<Post, 'id' | 'workspaceId' | 'brandId' | 'createdAt' | 'updatedAt'>
>

export interface PostRepository {
  list(query: PostListQuery): Promise<PaginatedResult<Post>>
  getById(id: string): Promise<Post | null>
  create(input: CreatePostInput): Promise<Post>
  update(id: string, input: UpdatePostInput): Promise<Post>
  softDelete(ids: string[]): Promise<void>
  restore(ids: string[]): Promise<void>
  duplicate(id: string): Promise<Post>
  bulkUpdate(ids: string[], patch: UpdatePostInput): Promise<void>
}

export interface WorkspaceRepository {
  getPrimary(): Promise<Workspace | null>
  getById(id: string): Promise<Workspace | null>
  upsert(workspace: Workspace): Promise<Workspace>
  clear(): Promise<void>
}

export interface BrandRepository {
  listByWorkspace(workspaceId: string): Promise<Brand[]>
  getById(id: string): Promise<Brand | null>
  upsert(brand: Brand): Promise<Brand>
  clear(): Promise<void>
}

export interface MetricSnapshotRepository {
  listByPost(postId: string): Promise<MetricSnapshot[]>
  listByBrand(brandId: string): Promise<MetricSnapshot[]>
  create(input: MetricSnapshot): Promise<MetricSnapshot>
  clear(): Promise<void>
}

export interface CreatorRepository {
  listByBrand(brandId: string, options?: { includeDeleted?: boolean }): Promise<Creator[]>
  getById(id: string): Promise<Creator | null>
  upsert(creator: Creator): Promise<Creator>
  softDelete(id: string): Promise<void>
  clear(): Promise<void>
}

export interface CampaignRepository {
  listByBrand(brandId: string): Promise<Campaign[]>
  getById(id: string): Promise<Campaign | null>
  upsert(campaign: Campaign): Promise<Campaign>
  clear(): Promise<void>
}

export interface AssetRepository {
  listByBrand(brandId: string): Promise<Asset[]>
  getById(id: string): Promise<Asset | null>
  upsert(asset: Asset): Promise<Asset>
  clear(): Promise<void>
}

export interface TagRepository {
  listByBrand(brandId: string): Promise<Tag[]>
  getById(id: string): Promise<Tag | null>
  upsert(tag: Tag): Promise<Tag>
  clear(): Promise<void>
}

export interface CreatorIntelBackupSnapshot {
  records: Record<string, unknown[]>
}

export interface BackupRepository {
  exportBackup(): Promise<BackupRecords>
  restoreBackup(backup: BackupRecords): Promise<void>
  previewBackup(backup: BackupRecords): {
    brands: number
    posts: number
    metricSnapshots: number
    creators: number
    campaigns: number
    assets: number
    tags: number
  }
  snapshotCreatorIntel?(): Promise<CreatorIntelBackupSnapshot | null>
  restoreCreatorIntelSnapshot?(snapshot: CreatorIntelBackupSnapshot): Promise<void>
}

export interface CreatorIntelWritePort {
  createPlatformAccount(input: {
    workspaceId: string
    brandId: string
    creatorId: string
    platform: string
    platformUserId: string
  }): Promise<never>
}

export interface CreatorIntelCapabilitiesPort {
  getCapabilities(brandId: string): Promise<CreatorIntelCapabilitiesResponse>
}

export interface AppRepositories {
  workspaces: WorkspaceRepository
  brands: BrandRepository
  posts: PostRepository
  metricSnapshots: MetricSnapshotRepository
  creators: CreatorRepository
  campaigns: CampaignRepository
  assets: AssetRepository
  tags: TagRepository
  backup: BackupRepository
}
