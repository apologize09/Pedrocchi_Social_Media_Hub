import { z } from 'zod'

import {
  assetSourceSchema,
  assetTypeSchema,
  campaignStatusSchema,
  contentTypeSchema,
  httpUrlSchema,
  isoDateTimeSchema,
  metricKeySchema,
  metricSourceSchema,
  nonNegativeFiniteNumberSchema,
  platformSchema,
  postStatusSchema,
  weekStartDaySchema,
} from '@/domain/schemas/common'

export const workspaceSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  timezone: z.string().min(1),
  weekStartDay: weekStartDaySchema,
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
})

export const brandSchema = z.object({
  id: z.string().min(1),
  workspaceId: z.string().min(1),
  name: z.string().min(1),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
})

export const postSchema = z
  .object({
    id: z.string().min(1),
    workspaceId: z.string().min(1),
    brandId: z.string().min(1),
    contentGroupId: z.string().min(1).optional(),
    title: z.string().min(1),
    platform: platformSchema,
    contentType: contentTypeSchema,
    campaignId: z.string().min(1).optional(),
    creatorId: z.string().min(1).optional(),
    status: postStatusSchema,
    scheduledAt: isoDateTimeSchema.optional(),
    publishedAt: isoDateTimeSchema.optional(),
    caption: z.string().optional(),
    hashtags: z.array(z.string()),
    assetIds: z.array(z.string()),
    assetLinks: z.array(z.string()),
    postUrl: httpUrlSchema.optional(),
    targetMetricKey: metricKeySchema.optional(),
    targetMetricValue: nonNegativeFiniteNumberSchema.optional(),
    targetMetrics: z
      .array(
        z.object({
          metricKey: metricKeySchema,
          metricValue: nonNegativeFiniteNumberSchema,
        }),
      )
      .optional(),
    notes: z.string().optional(),
    createdAt: isoDateTimeSchema,
    updatedAt: isoDateTimeSchema,
    deletedAt: isoDateTimeSchema.optional(),
  })
  .superRefine((value, ctx) => {
    const hasKey = value.targetMetricKey !== undefined
    const hasValue = value.targetMetricValue !== undefined
    if (hasKey !== hasValue) {
      ctx.addIssue({
        code: 'custom',
        message: 'targetMetricKey and targetMetricValue must be set together',
        path: hasKey ? ['targetMetricValue'] : ['targetMetricKey'],
      })
    }
  })

export const metricSnapshotSchema = z.object({
  id: z.string().min(1),
  workspaceId: z.string().min(1),
  brandId: z.string().min(1),
  postId: z.string().min(1),
  platform: platformSchema,
  metricKey: metricKeySchema,
  metricValue: nonNegativeFiniteNumberSchema,
  capturedAt: isoDateTimeSchema,
  periodStart: isoDateTimeSchema.optional(),
  periodEnd: isoDateTimeSchema.optional(),
  source: metricSourceSchema,
  sourceLabel: z.string().optional(),
  createdAt: isoDateTimeSchema,
})

export const creatorSchema = z.object({
  id: z.string().min(1),
  workspaceId: z.string().min(1),
  brandId: z.string().min(1),
  name: z.string().min(1),
  email: z.email().optional(),
  avatarUrl: httpUrlSchema.optional(),
  roleLabel: z.string().optional(),
  platformHandles: z.partialRecord(platformSchema, z.string().min(1)).optional(),
  notes: z.string().optional(),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
  deletedAt: isoDateTimeSchema.optional(),
})

export const campaignSchema = z.object({
  id: z.string().min(1),
  workspaceId: z.string().min(1),
  brandId: z.string().min(1),
  name: z.string().min(1),
  objective: z.string().optional(),
  startDate: isoDateTimeSchema.optional(),
  endDate: isoDateTimeSchema.optional(),
  status: campaignStatusSchema,
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
})

export const assetSchema = z.object({
  id: z.string().min(1),
  workspaceId: z.string().min(1),
  brandId: z.string().min(1),
  name: z.string().min(1),
  type: assetTypeSchema,
  mimeType: z.string().optional(),
  sizeBytes: nonNegativeFiniteNumberSchema.optional(),
  url: httpUrlSchema.optional(),
  storageKey: z.string().optional(),
  source: assetSourceSchema,
  createdAt: isoDateTimeSchema,
})

export const tagSchema = z.object({
  id: z.string().min(1),
  workspaceId: z.string().min(1),
  brandId: z.string().min(1),
  name: z.string().min(1),
  color: z.string().optional(),
})

export const LEGACY_BACKUP_SCHEMA_VERSION = 1 as const
export const BACKUP_SCHEMA_VERSION = 2 as const

const backupRecordsSchema = {
  exportedAt: isoDateTimeSchema,
  workspace: workspaceSchema,
  brands: z.array(brandSchema),
  posts: z.array(postSchema),
  metricSnapshots: z.array(metricSnapshotSchema),
  creators: z.array(creatorSchema),
  campaigns: z.array(campaignSchema),
  assets: z.array(assetSchema),
  tags: z.array(tagSchema),
}

export const backupCountsSchema = z.object({
  brands: z.number().int().nonnegative(),
  posts: z.number().int().nonnegative(),
  metricSnapshots: z.number().int().nonnegative(),
  creators: z.number().int().nonnegative(),
  campaigns: z.number().int().nonnegative(),
  assets: z.number().int().nonnegative(),
  tags: z.number().int().nonnegative(),
})

export const legacyWorkspaceBackupSchema = z.object({
  schemaVersion: z.literal(LEGACY_BACKUP_SCHEMA_VERSION),
  ...backupRecordsSchema,
})

export const workspaceBackupSchema = z.object({
  schemaVersion: z.literal(BACKUP_SCHEMA_VERSION),
  appVersion: z.string().min(1),
  checksum: z.string().regex(/^[a-f0-9]{64}$/),
  counts: backupCountsSchema,
  ...backupRecordsSchema,
})

export type BackupCounts = z.infer<typeof backupCountsSchema>
export type LegacyWorkspaceBackup = z.infer<typeof legacyWorkspaceBackupSchema>
export type WorkspaceBackup = z.infer<typeof workspaceBackupSchema>
export type AnyWorkspaceBackup = WorkspaceBackup | LegacyWorkspaceBackup
export type BackupRecords = Pick<
  AnyWorkspaceBackup,
  | 'workspace'
  | 'brands'
  | 'posts'
  | 'metricSnapshots'
  | 'creators'
  | 'campaigns'
  | 'assets'
  | 'tags'
>

export const CREATOR_INTEL_BACKUP_KEYS = [
  'creatorIntel',
  'platformIntegrations',
  'platformConnections',
  'platformAuthorizations',
  'creatorPlatformAccounts',
  'creatorDiscoveryCandidates',
  'creatorContents',
  'creatorContentMetricSnapshots',
  'creatorAccountMetricSnapshots',
  'creatorSyncJobs',
  'creatorSyncLogs',
] as const

export function backupPayloadHasCreatorIntel(input: unknown): boolean {
  if (!input || typeof input !== 'object') return false
  return CREATOR_INTEL_BACKUP_KEYS.some((key) => key in input)
}

export function parseWorkspaceBackup(input: unknown) {
  return z.union([workspaceBackupSchema, legacyWorkspaceBackupSchema]).safeParse(input)
}
