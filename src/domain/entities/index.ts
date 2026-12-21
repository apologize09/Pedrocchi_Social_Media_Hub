import type {
  AssetSource,
  AssetType,
  CampaignStatus,
  ContentType,
  MetricKey,
  MetricSource,
  Platform,
  PostStatus,
  WeekStartDay,
} from '@/domain/enums'

export interface Workspace {
  id: string
  name: string
  timezone: string
  weekStartDay: WeekStartDay
  createdAt: string
  updatedAt: string
}

export interface Brand {
  id: string
  workspaceId: string
  name: string
  createdAt: string
  updatedAt: string
}

export interface Post {
  id: string
  workspaceId: string
  brandId: string
  contentGroupId?: string
  title: string
  platform: Platform
  contentType: ContentType
  campaignId?: string
  creatorId?: string
  status: PostStatus
  scheduledAt?: string
  publishedAt?: string
  caption?: string
  hashtags: string[]
  assetIds: string[]
  assetLinks: string[]
  postUrl?: string
  /** Primary target used by progress cell; kept in sync with targetMetrics[0]. */
  targetMetricKey?: MetricKey
  targetMetricValue?: number
  /** Optional extra targets for the same post/platform. */
  targetMetrics?: Array<{ metricKey: MetricKey; metricValue: number }>
  notes?: string
  createdAt: string
  updatedAt: string
  deletedAt?: string
}

export interface MetricSnapshot {
  id: string
  workspaceId: string
  brandId: string
  postId: string
  platform: Platform
  metricKey: MetricKey
  metricValue: number
  capturedAt: string
  periodStart?: string
  periodEnd?: string
  source: MetricSource
  sourceLabel?: string
  createdAt: string
}

export interface Creator {
  id: string
  workspaceId: string
  brandId: string
  name: string
  email?: string
  avatarUrl?: string
  roleLabel?: string
  platformHandles?: Partial<Record<Platform, string>>
  notes?: string
  createdAt: string
  updatedAt: string
  deletedAt?: string
}

export interface Campaign {
  id: string
  workspaceId: string
  brandId: string
  name: string
  objective?: string
  startDate?: string
  endDate?: string
  status: CampaignStatus
  createdAt: string
  updatedAt: string
}

export interface Asset {
  id: string
  workspaceId: string
  brandId: string
  name: string
  type: AssetType
  mimeType?: string
  sizeBytes?: number
  url?: string
  storageKey?: string
  source: AssetSource
  createdAt: string
}

export interface Tag {
  id: string
  workspaceId: string
  brandId: string
  name: string
  color?: string
}
