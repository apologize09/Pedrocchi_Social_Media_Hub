import type { AppRepositories } from '@/application/ports'
import type {
  DuplicateStrategy,
  ImportCommitResult,
  NormalizedImportRow,
} from '@/application/import/types'
import type { UpdatePostInput } from '@/application/ports'
import type { Campaign, Creator, Post } from '@/domain/entities'
import type { MetricKey } from '@/domain/enums'
import { sanitizeSpreadsheetCell } from '@/domain/export/spreadsheetSafety'
import { createId, nowIso } from '@/domain/ids'

function buildNotes(row: NormalizedImportRow, previousNotes?: string): string | undefined {
  const markers: string[] = []
  if (row.externalId) markers.push(`[externalId:${row.externalId}]`)
  if (row.importKey) markers.push(`[importKey:${row.importKey}]`)
  const base = previousNotes?.replace(/\s*\[(externalId|importKey):[^\]]+\]/g, '').trim()
  const combined = [...(base ? [base] : []), ...markers, row.notes].filter(Boolean).join(' ')
  return combined || undefined
}

function resolveTargets(row: NormalizedImportRow): {
  targetMetricKey?: MetricKey
  targetMetricValue?: number
  targetMetrics?: Array<{ metricKey: MetricKey; metricValue: number }>
} {
  const targetMetrics =
    row.targetMetrics && row.targetMetrics.length > 0
      ? row.targetMetrics
      : row.targetMetricKey && row.targetMetricValue !== undefined
        ? [{ metricKey: row.targetMetricKey, metricValue: row.targetMetricValue }]
        : undefined
  return {
    targetMetrics,
    targetMetricKey: targetMetrics?.[0]?.metricKey ?? row.targetMetricKey,
    targetMetricValue: targetMetrics?.[0]?.metricValue ?? row.targetMetricValue,
  }
}

async function resolveCreator(
  repos: AppRepositories,
  workspaceId: string,
  brandId: string,
  name: string | undefined,
  cache: Map<string, Creator>,
): Promise<string | undefined> {
  if (!name) return undefined
  const key = name.toLowerCase()
  const cached = cache.get(key)
  if (cached) return cached.id

  const existing = (await repos.creators.listByBrand(brandId)).find(
    (creator) => creator.name.toLowerCase() === key,
  )
  if (existing) {
    cache.set(key, existing)
    return existing.id
  }

  const now = nowIso()
  const created = await repos.creators.upsert({
    id: createId(),
    workspaceId,
    brandId,
    name,
    createdAt: now,
    updatedAt: now,
  })
  cache.set(key, created)
  return created.id
}

async function resolveCampaign(
  repos: AppRepositories,
  workspaceId: string,
  brandId: string,
  name: string | undefined,
  cache: Map<string, Campaign>,
): Promise<string | undefined> {
  if (!name) return undefined
  const key = name.toLowerCase()
  const cached = cache.get(key)
  if (cached) return cached.id

  const existing = (await repos.campaigns.listByBrand(brandId)).find(
    (campaign) => campaign.name.toLowerCase() === key,
  )
  if (existing) {
    cache.set(key, existing)
    return existing.id
  }

  const now = nowIso()
  const created = await repos.campaigns.upsert({
    id: createId(),
    workspaceId,
    brandId,
    name,
    status: 'active',
    createdAt: now,
    updatedAt: now,
  })
  cache.set(key, created)
  return created.id
}

async function writeMetrics(
  repos: AppRepositories,
  workspaceId: string,
  brandId: string,
  post: Post,
  metrics: Partial<Record<MetricKey, number>>,
) {
  const now = nowIso()
  for (const [metricKey, metricValue] of Object.entries(metrics) as Array<
    [MetricKey, number | undefined]
  >) {
    if (metricValue === undefined) continue
    await repos.metricSnapshots.create({
      id: createId(),
      workspaceId,
      brandId,
      postId: post.id,
      platform: post.platform,
      metricKey,
      metricValue,
      capturedAt: now,
      source: 'csv_import',
      createdAt: now,
    })
  }
}

function toRejectedCsv(rows: NormalizedImportRow[]): string {
  const header = ['rowNumber', 'title', 'platform', 'errors']
  const lines = [header.join(',')]
  for (const row of rows) {
    const errors = row.issues
      .filter((issue) => issue.level === 'error')
      .map((issue) => issue.message)
      .join('; ')
    lines.push(
      [
        row.rowNumber,
        JSON.stringify(sanitizeSpreadsheetCell(row.title ?? '')),
        JSON.stringify(sanitizeSpreadsheetCell(row.platform ?? '')),
        JSON.stringify(sanitizeSpreadsheetCell(errors)),
      ].join(','),
    )
  }
  return `${lines.join('\n')}\n`
}

export async function commitImport(options: {
  repos: AppRepositories
  workspaceId: string
  brandId: string
  rows: NormalizedImportRow[]
  strategy: DuplicateStrategy
  confirmed: boolean
}): Promise<ImportCommitResult> {
  if (!options.confirmed) {
    throw new Error('Import requires explicit confirmation')
  }

  const creatorCache = new Map<string, Creator>()
  const campaignCache = new Map<string, Campaign>()
  const groupIdByKey = new Map<string, string>()
  let created = 0
  let updated = 0
  let skipped = 0
  const rejected: NormalizedImportRow[] = []

  function resolveGroupId(row: NormalizedImportRow, forceGroup: boolean): string | undefined {
    if (row.contentGroupId) return row.contentGroupId
    if (!forceGroup && !row.provisionalGroupKey) return undefined
    const key = row.provisionalGroupKey ?? row.contentGroupId
    if (!key) return undefined
    const existing = groupIdByKey.get(key)
    if (existing) return existing
    const next = createId()
    groupIdByKey.set(key, next)
    return next
  }

  for (const row of options.rows) {
    if (row.issues.some((issue) => issue.level === 'error') || !row.title || !row.platform) {
      rejected.push(row)
      continue
    }

    const targets = resolveTargets(row)
    const forceGroup = Boolean(row.provisionalGroupKey) || (row.platforms?.length ?? 0) > 1

    if (row.match) {
      if (options.strategy === 'skip') {
        skipped += 1
        continue
      }
      if (options.strategy === 'create') {
        // fall through to create a new record intentionally
      } else if (options.strategy === 'update') {
        const creatorId = await resolveCreator(
          options.repos,
          options.workspaceId,
          options.brandId,
          row.creatorName,
          creatorCache,
        )
        const campaignId = await resolveCampaign(
          options.repos,
          options.workspaceId,
          options.brandId,
          row.campaignName,
          campaignCache,
        )
        const existing = await options.repos.posts.getById(row.match.postId)
        if (!existing) {
          rejected.push(row)
          continue
        }
        const patch: UpdatePostInput = {
          title: row.title,
          platform: row.platform,
          notes: buildNotes(row, existing.notes),
          contentGroupId:
            resolveGroupId(row, forceGroup) ?? existing.contentGroupId ?? row.contentGroupId,
        }
        if (row.source.contentType?.trim() && row.contentType) {
          patch.contentType = row.contentType
        }
        if (row.source.status?.trim() && row.status) patch.status = row.status
        if (row.scheduledAt !== undefined) patch.scheduledAt = row.scheduledAt
        if (row.publishedAt !== undefined) patch.publishedAt = row.publishedAt
        if (row.caption !== undefined) patch.caption = row.caption
        if (row.source.hashtags?.trim()) patch.hashtags = row.hashtags
        if (row.postUrl !== undefined) patch.postUrl = row.postUrl
        if (row.creatorName) patch.creatorId = creatorId
        if (row.campaignName) patch.campaignId = campaignId
        if (targets.targetMetricKey !== undefined) patch.targetMetricKey = targets.targetMetricKey
        if (targets.targetMetricValue !== undefined) {
          patch.targetMetricValue = targets.targetMetricValue
        }
        if (targets.targetMetrics !== undefined) patch.targetMetrics = targets.targetMetrics

        const next = await options.repos.posts.update(existing.id, patch)
        await writeMetrics(
          options.repos,
          options.workspaceId,
          options.brandId,
          next,
          row.metrics,
        )
        updated += 1
        continue
      }
    }

    const creatorId = await resolveCreator(
      options.repos,
      options.workspaceId,
      options.brandId,
      row.creatorName,
      creatorCache,
    )
    const campaignId = await resolveCampaign(
      options.repos,
      options.workspaceId,
      options.brandId,
      row.campaignName,
      campaignCache,
    )

    const post = await options.repos.posts.create({
      workspaceId: options.workspaceId,
      brandId: options.brandId,
      contentGroupId: resolveGroupId(row, forceGroup),
      title: row.title,
      platform: row.platform,
      contentType: row.contentType ?? 'other',
      status: row.status ?? 'draft',
      scheduledAt: row.scheduledAt,
      publishedAt: row.publishedAt,
      caption: row.caption,
      hashtags: row.hashtags,
      assetIds: [],
      assetLinks: [],
      postUrl: row.postUrl,
      notes: buildNotes(row),
      creatorId,
      campaignId,
      targetMetricKey: targets.targetMetricKey,
      targetMetricValue: targets.targetMetricValue,
      targetMetrics: targets.targetMetrics,
    })
    await writeMetrics(options.repos, options.workspaceId, options.brandId, post, row.metrics)
    created += 1
  }

  return {
    created,
    updated,
    skipped,
    rejected: rejected.length,
    rejectedCsv: toRejectedCsv(rejected),
  }
}
