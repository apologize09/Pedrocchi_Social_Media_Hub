import type {
  Asset,
  Brand,
  Campaign,
  Creator,
  MetricSnapshot,
  Post,
  Tag,
  Workspace,
} from '../src/domain/entities/index.ts'
import type {
  Asset as AssetRow,
  Brand as BrandRow,
  Campaign as CampaignRow,
  Creator as CreatorRow,
  MetricSnapshot as MetricSnapshotRow,
  Post as PostRow,
  Tag as TagRow,
  Workspace as WorkspaceRow,
} from '@prisma/client'

function iso(value: Date | null | undefined): string | undefined {
  return value ? value.toISOString() : undefined
}

function requiredIso(value: Date): string {
  return value.toISOString()
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.map(String) : []
}

export function toWorkspace(row: WorkspaceRow): Workspace {
  return {
    id: row.id,
    name: row.name,
    timezone: row.timezone,
    weekStartDay: row.weekStartDay === 0 ? 0 : 1,
    createdAt: requiredIso(row.createdAt),
    updatedAt: requiredIso(row.updatedAt),
  }
}

export function toBrand(row: BrandRow): Brand {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    name: row.name,
    createdAt: requiredIso(row.createdAt),
    updatedAt: requiredIso(row.updatedAt),
  }
}

export function toPost(row: PostRow): Post {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    brandId: row.brandId,
    contentGroupId: row.contentGroupId ?? undefined,
    title: row.title,
    platform: row.platform as Post['platform'],
    contentType: row.contentType as Post['contentType'],
    campaignId: row.campaignId ?? undefined,
    creatorId: row.creatorId ?? undefined,
    status: row.status as Post['status'],
    scheduledAt: iso(row.scheduledAt),
    publishedAt: iso(row.publishedAt),
    caption: row.caption ?? undefined,
    hashtags: asStringArray(row.hashtags),
    assetIds: asStringArray(row.assetIds),
    assetLinks: asStringArray(row.assetLinks),
    postUrl: row.postUrl ?? undefined,
    targetMetricKey: (row.targetMetricKey as Post['targetMetricKey']) ?? undefined,
    targetMetricValue: row.targetMetricValue ?? undefined,
    targetMetrics: Array.isArray(row.targetMetrics)
      ? (row.targetMetrics as Post['targetMetrics'])
      : undefined,
    notes: row.notes ?? undefined,
    createdAt: requiredIso(row.createdAt),
    updatedAt: requiredIso(row.updatedAt),
    deletedAt: iso(row.deletedAt),
  }
}

export function toMetricSnapshot(row: MetricSnapshotRow): MetricSnapshot {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    brandId: row.brandId,
    postId: row.postId,
    platform: row.platform as MetricSnapshot['platform'],
    metricKey: row.metricKey as MetricSnapshot['metricKey'],
    metricValue: row.metricValue,
    capturedAt: requiredIso(row.capturedAt),
    periodStart: iso(row.periodStart),
    periodEnd: iso(row.periodEnd),
    source: row.source as MetricSnapshot['source'],
    sourceLabel: row.sourceLabel ?? undefined,
    createdAt: requiredIso(row.createdAt),
  }
}

export function toCreator(row: CreatorRow): Creator {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    brandId: row.brandId,
    name: row.name,
    email: row.email ?? undefined,
    avatarUrl: row.avatarUrl ?? undefined,
    roleLabel: row.roleLabel ?? undefined,
    platformHandles:
      row.platformHandles && typeof row.platformHandles === 'object'
        ? (row.platformHandles as Creator['platformHandles'])
        : undefined,
    notes: row.notes ?? undefined,
    createdAt: requiredIso(row.createdAt),
    updatedAt: requiredIso(row.updatedAt),
    deletedAt: iso(row.deletedAt),
  }
}

export function toCampaign(row: CampaignRow): Campaign {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    brandId: row.brandId,
    name: row.name,
    objective: row.objective ?? undefined,
    startDate: iso(row.startDate),
    endDate: iso(row.endDate),
    status: row.status as Campaign['status'],
    createdAt: requiredIso(row.createdAt),
    updatedAt: requiredIso(row.updatedAt),
  }
}

export function toAsset(row: AssetRow): Asset {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    brandId: row.brandId,
    name: row.name,
    type: row.type as Asset['type'],
    mimeType: row.mimeType ?? undefined,
    sizeBytes: row.sizeBytes ?? undefined,
    url: row.url ?? undefined,
    storageKey: row.storageKey ?? undefined,
    source: row.source as Asset['source'],
    createdAt: requiredIso(row.createdAt),
  }
}

export function toTag(row: TagRow): Tag {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    brandId: row.brandId,
    name: row.name,
    color: row.color ?? undefined,
  }
}

export function toDate(value: string | undefined): Date | null {
  return value ? new Date(value) : null
}
