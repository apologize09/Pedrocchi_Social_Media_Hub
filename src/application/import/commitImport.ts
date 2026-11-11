import type { AppRepositories } from '@/application/ports'
import type {
  DuplicateStrategy,
  ImportCommitResult,
  NormalizedImportRow,
} from '@/application/import/types'
import type { Campaign, Creator, Post } from '@/domain/entities'
import type { MetricKey } from '@/domain/enums'
import { createId, nowIso } from '@/domain/ids'

function buildNotes(row: NormalizedImportRow, previousNotes?: string): string | undefined {
  const markers: string[] = []
  if (row.externalId) markers.push(`[externalId:${row.externalId}]`)
  if (row.importKey) markers.push(`[importKey:${row.importKey}]`)
  const base = previousNotes?.replace(/\s*\[(externalId|importKey):[^\]]+\]/g, '').trim()
  const combined = [...(base ? [base] : []), ...markers, row.notes].filter(Boolean).join(' ')
  return combined || undefined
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
      [row.rowNumber, JSON.stringify(row.title ?? ''), row.platform ?? '', JSON.stringify(errors)].join(
        ',',
      ),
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
  let created = 0
  let updated = 0
  let skipped = 0
  const rejected: NormalizedImportRow[] = []

  for (const row of options.rows) {
    if (row.issues.some((issue) => issue.level === 'error') || !row.title || !row.platform) {
      rejected.push(row)
      continue
    }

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
        const next = await options.repos.posts.update(existing.id, {
          title: row.title,
          platform: row.platform,
          contentType: row.contentType ?? existing.contentType,
          status: row.status ?? existing.status,
          scheduledAt: row.scheduledAt,
          publishedAt: row.publishedAt,
          caption: row.caption,
          hashtags: row.hashtags,
          postUrl: row.postUrl,
          notes: buildNotes(row, existing.notes),
          creatorId,
          campaignId,
          targetMetricKey: row.targetMetricKey,
          targetMetricValue: row.targetMetricValue,
        })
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
      targetMetricKey: row.targetMetricKey,
      targetMetricValue: row.targetMetricValue,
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
