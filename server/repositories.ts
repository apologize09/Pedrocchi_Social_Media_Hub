import type { Prisma, PrismaClient } from '@prisma/client'

import type {
  AppRepositories,
  CreatePostInput,
  PaginatedResult,
  PostListQuery,
} from '../src/application/ports.ts'
import type { BackupRecords } from '../src/domain/schemas/entities.ts'
import { createId, nowIso } from '../src/domain/ids.ts'
import {
  deleteCreatorIntelRecords,
  restoreCreatorIntelRecords,
  snapshotCreatorIntelRecords,
} from './intelTables.ts'
import {
  assetSchema,
  brandSchema,
  campaignSchema,
  creatorSchema,
  metricSnapshotSchema,
  postSchema,
  tagSchema,
  workspaceSchema,
} from '../src/domain/schemas/entities.ts'
import type { Post } from '../src/domain/entities/index.ts'
import {
  toAsset,
  toBrand,
  toCampaign,
  toCreator,
  toDate,
  toMetricSnapshot,
  toPost,
  toTag,
  toWorkspace,
} from './mappers.ts'

function normalizePost(input: CreatePostInput, timestamps?: { createdAt: string; updatedAt: string }): Post {
  const now = nowIso()
  return postSchema.parse({
    ...input,
    id: input.id ?? createId(),
    hashtags: input.hashtags ?? [],
    assetIds: input.assetIds ?? [],
    assetLinks: input.assetLinks ?? [],
    createdAt: timestamps?.createdAt ?? now,
    updatedAt: timestamps?.updatedAt ?? now,
  }) as Post
}

async function ensureContentGroup(
  prisma: PrismaClient | Prisma.TransactionClient,
  post: Pick<Post, 'contentGroupId' | 'workspaceId' | 'brandId'>,
) {
  if (!post.contentGroupId) return
  const now = new Date()
  await prisma.contentGroup.upsert({
    where: { id: post.contentGroupId },
    create: {
      id: post.contentGroupId,
      workspaceId: post.workspaceId,
      brandId: post.brandId,
      createdAt: now,
      updatedAt: now,
    },
    update: { updatedAt: now },
  })
}

function postWriteData(post: Post) {
  return {
    id: post.id,
    workspaceId: post.workspaceId,
    brandId: post.brandId,
    contentGroupId: post.contentGroupId ?? null,
    title: post.title,
    platform: post.platform,
    contentType: post.contentType,
    campaignId: post.campaignId ?? null,
    creatorId: post.creatorId ?? null,
    status: post.status,
    scheduledAt: toDate(post.scheduledAt),
    publishedAt: toDate(post.publishedAt),
    caption: post.caption ?? null,
    hashtags: post.hashtags,
    assetIds: post.assetIds,
    assetLinks: post.assetLinks,
    postUrl: post.postUrl ?? null,
    targetMetricKey: post.targetMetricKey ?? null,
    targetMetricValue: post.targetMetricValue ?? null,
    targetMetrics: post.targetMetrics ?? undefined,
    notes: post.notes ?? null,
    createdAt: new Date(post.createdAt),
    updatedAt: new Date(post.updatedAt),
    deletedAt: toDate(post.deletedAt),
  }
}

export function createPrismaRepositories(prisma: PrismaClient): AppRepositories {
  return {
    workspaces: {
      async getPrimary() {
        const row = await prisma.workspace.findFirst({ orderBy: { createdAt: 'asc' } })
        return row ? toWorkspace(row) : null
      },
      async getById(id) {
        const row = await prisma.workspace.findUnique({ where: { id } })
        return row ? toWorkspace(row) : null
      },
      async upsert(workspace) {
        const parsed = workspaceSchema.parse(workspace)
        const row = await prisma.workspace.upsert({
          where: { id: parsed.id },
          create: {
            id: parsed.id,
            name: parsed.name,
            timezone: parsed.timezone,
            weekStartDay: parsed.weekStartDay,
            createdAt: new Date(parsed.createdAt),
            updatedAt: new Date(parsed.updatedAt),
          },
          update: {
            name: parsed.name,
            timezone: parsed.timezone,
            weekStartDay: parsed.weekStartDay,
            updatedAt: new Date(parsed.updatedAt),
          },
        })
        return toWorkspace(row)
      },
      async clear() {
        await deleteCreatorIntelRecords(prisma)
        await prisma.workspace.deleteMany()
      },
    },
    brands: {
      async listByWorkspace(workspaceId) {
        const rows = await prisma.brand.findMany({ where: { workspaceId } })
        return rows.map(toBrand)
      },
      async getById(id) {
        const row = await prisma.brand.findUnique({ where: { id } })
        return row ? toBrand(row) : null
      },
      async upsert(brand) {
        const parsed = brandSchema.parse(brand)
        const row = await prisma.brand.upsert({
          where: { id: parsed.id },
          create: {
            id: parsed.id,
            workspaceId: parsed.workspaceId,
            name: parsed.name,
            createdAt: new Date(parsed.createdAt),
            updatedAt: new Date(parsed.updatedAt),
          },
          update: {
            name: parsed.name,
            updatedAt: new Date(parsed.updatedAt),
          },
        })
        return toBrand(row)
      },
      async clear() {
        await deleteCreatorIntelRecords(prisma)
        await prisma.brand.deleteMany()
      },
    },
    posts: {
      async list(query: PostListQuery): Promise<PaginatedResult<Post>> {
        const page = Math.max(1, query.page ?? 1)
        const pageSize = Math.min(10_000, Math.max(1, query.pageSize ?? 50))
        const where: Prisma.PostWhereInput = {
          workspaceId: query.workspaceId,
          ...(query.brandId ? { brandId: query.brandId } : {}),
          ...(query.includeDeleted ? {} : { deletedAt: null }),
          ...(query.status ? { status: query.status } : {}),
          ...(query.platform ? { platform: query.platform } : {}),
        }
        let rows = await prisma.post.findMany({
          where,
          orderBy: { updatedAt: 'desc' },
        })
        if (query.search?.trim()) {
          const needle = query.search.trim().toLowerCase()
          rows = rows.filter((row) => {
            const haystack = [
              row.title,
              row.caption ?? '',
              row.notes ?? '',
              ...((row.hashtags as string[]) ?? []),
            ]
              .join(' ')
              .toLowerCase()
            return haystack.includes(needle)
          })
        }
        const total = rows.length
        const start = (page - 1) * pageSize
        return {
          items: rows.slice(start, start + pageSize).map(toPost),
          total,
          page,
          pageSize,
        }
      },
      async getById(id) {
        const row = await prisma.post.findUnique({ where: { id } })
        return row ? toPost(row) : null
      },
      async create(input) {
        const post = normalizePost(input)
        await ensureContentGroup(prisma, post)
        const row = await prisma.post.create({ data: postWriteData(post) })
        return toPost(row)
      },
      async update(id, input) {
        const existing = await prisma.post.findUnique({ where: { id } })
        if (!existing) throw new Error(`Post not found: ${id}`)
        const cleanedInput = Object.fromEntries(
          Object.entries(input).map(([key, value]) => [key, value === null ? undefined : value]),
        )
        const next = postSchema.parse({
          ...toPost(existing),
          ...cleanedInput,
          id: existing.id,
          workspaceId: existing.workspaceId,
          brandId: existing.brandId,
          createdAt: existing.createdAt.toISOString(),
          updatedAt: nowIso(),
        })
        await ensureContentGroup(prisma, next)
        const row = await prisma.post.update({
          where: { id },
          data: postWriteData(next),
        })
        return toPost(row)
      },
      async softDelete(ids) {
        const deletedAt = new Date()
        await prisma.post.updateMany({
          where: { id: { in: ids }, deletedAt: null },
          data: { deletedAt, updatedAt: deletedAt },
        })
      },
      async restore(ids) {
        const updatedAt = new Date()
        await prisma.post.updateMany({
          where: { id: { in: ids }, deletedAt: { not: null } },
          data: { deletedAt: null, updatedAt },
        })
      },
      async duplicate(id) {
        const existing = await prisma.post.findUnique({ where: { id } })
        if (!existing) throw new Error(`Post not found: ${id}`)
        const current = toPost(existing)
        const now = nowIso()
        const duplicate = normalizePost(
          {
            ...current,
            title: `${current.title} (copy)`,
            status: current.status === 'published' ? 'draft' : current.status,
            publishedAt: undefined,
            postUrl: undefined,
          },
          { createdAt: now, updatedAt: now },
        )
        await ensureContentGroup(prisma, duplicate)
        const row = await prisma.post.create({ data: postWriteData(duplicate) })
        return toPost(row)
      },
      async bulkUpdate(ids, patch) {
        await prisma.$transaction(async (tx) => {
          for (const id of ids) {
            const existing = await tx.post.findUnique({ where: { id } })
            if (!existing) continue
            const cleanedPatch = Object.fromEntries(
              Object.entries(patch).map(([key, value]) => [key, value === null ? undefined : value]),
            )
            const next = postSchema.parse({
              ...toPost(existing),
              ...cleanedPatch,
              id: existing.id,
              workspaceId: existing.workspaceId,
              brandId: existing.brandId,
              createdAt: existing.createdAt.toISOString(),
              updatedAt: nowIso(),
            })
            await ensureContentGroup(tx, next)
            await tx.post.update({ where: { id }, data: postWriteData(next) })
          }
        })
      },
    },
    metricSnapshots: {
      async listByPost(postId) {
        const rows = await prisma.metricSnapshot.findMany({ where: { postId } })
        return rows.map(toMetricSnapshot)
      },
      async listByBrand(brandId) {
        const rows = await prisma.metricSnapshot.findMany({ where: { brandId } })
        return rows.map(toMetricSnapshot)
      },
      async create(input) {
        const parsed = metricSnapshotSchema.parse(input)
        const row = await prisma.metricSnapshot.create({
          data: {
            id: parsed.id,
            workspaceId: parsed.workspaceId,
            brandId: parsed.brandId,
            postId: parsed.postId,
            platform: parsed.platform,
            metricKey: parsed.metricKey,
            metricValue: parsed.metricValue,
            source: parsed.source,
            periodStart: toDate(parsed.periodStart),
            periodEnd: toDate(parsed.periodEnd),
            capturedAt: new Date(parsed.capturedAt),
            createdAt: new Date(parsed.createdAt),
            sourceLabel: parsed.sourceLabel ?? null,
          },
        })
        return toMetricSnapshot(row)
      },
      async clear() {
        await prisma.metricSnapshot.deleteMany()
      },
    },
    creators: {
      async listByBrand(brandId, options) {
        const rows = await prisma.creator.findMany({
          where: {
            brandId,
            ...(options?.includeDeleted ? {} : { deletedAt: null }),
          },
        })
        return rows.map(toCreator)
      },
      async getById(id) {
        const row = await prisma.creator.findUnique({ where: { id } })
        return row ? toCreator(row) : null
      },
      async upsert(creator) {
        const parsed = creatorSchema.parse(creator)
        const row = await prisma.creator.upsert({
          where: { id: parsed.id },
          create: {
            id: parsed.id,
            workspaceId: parsed.workspaceId,
            brandId: parsed.brandId,
            name: parsed.name,
            email: parsed.email ?? null,
            avatarUrl: parsed.avatarUrl ?? null,
            roleLabel: parsed.roleLabel ?? null,
            platformHandles: parsed.platformHandles ?? undefined,
            notes: parsed.notes ?? null,
            createdAt: new Date(parsed.createdAt),
            updatedAt: new Date(parsed.updatedAt),
            deletedAt: toDate(parsed.deletedAt),
          },
          update: {
            name: parsed.name,
            email: parsed.email ?? null,
            avatarUrl: parsed.avatarUrl ?? null,
            roleLabel: parsed.roleLabel ?? null,
            platformHandles: parsed.platformHandles ?? undefined,
            notes: parsed.notes ?? null,
            updatedAt: new Date(parsed.updatedAt),
            deletedAt: toDate(parsed.deletedAt),
          },
        })
        return toCreator(row)
      },
      async softDelete(id) {
        const existing = await prisma.creator.findUnique({ where: { id } })
        if (!existing || existing.deletedAt) return
        const deletedAt = new Date()
        await prisma.creator.update({
          where: { id },
          data: { deletedAt, updatedAt: deletedAt },
        })
      },
      async clear() {
        await deleteCreatorIntelRecords(prisma)
        await prisma.creator.deleteMany()
      },
    },
    campaigns: {
      async listByBrand(brandId) {
        const rows = await prisma.campaign.findMany({ where: { brandId } })
        return rows.map(toCampaign)
      },
      async getById(id) {
        const row = await prisma.campaign.findUnique({ where: { id } })
        return row ? toCampaign(row) : null
      },
      async upsert(campaign) {
        const parsed = campaignSchema.parse(campaign)
        const row = await prisma.campaign.upsert({
          where: { id: parsed.id },
          create: {
            id: parsed.id,
            workspaceId: parsed.workspaceId,
            brandId: parsed.brandId,
            name: parsed.name,
            objective: parsed.objective ?? null,
            startDate: toDate(parsed.startDate),
            endDate: toDate(parsed.endDate),
            status: parsed.status,
            createdAt: new Date(parsed.createdAt),
            updatedAt: new Date(parsed.updatedAt),
          },
          update: {
            name: parsed.name,
            objective: parsed.objective ?? null,
            startDate: toDate(parsed.startDate),
            endDate: toDate(parsed.endDate),
            status: parsed.status,
            updatedAt: new Date(parsed.updatedAt),
          },
        })
        return toCampaign(row)
      },
      async clear() {
        await prisma.campaign.deleteMany()
      },
    },
    assets: {
      async listByBrand(brandId) {
        const rows = await prisma.asset.findMany({ where: { brandId } })
        return rows.map(toAsset)
      },
      async getById(id) {
        const row = await prisma.asset.findUnique({ where: { id } })
        return row ? toAsset(row) : null
      },
      async upsert(asset) {
        const parsed = assetSchema.parse(asset)
        const row = await prisma.asset.upsert({
          where: { id: parsed.id },
          create: {
            id: parsed.id,
            workspaceId: parsed.workspaceId,
            brandId: parsed.brandId,
            name: parsed.name,
            type: parsed.type,
            mimeType: parsed.mimeType ?? null,
            sizeBytes: parsed.sizeBytes ?? null,
            url: parsed.url ?? null,
            storageKey: parsed.storageKey ?? null,
            source: parsed.source,
            createdAt: new Date(parsed.createdAt),
          },
          update: {
            name: parsed.name,
            type: parsed.type,
            mimeType: parsed.mimeType ?? null,
            sizeBytes: parsed.sizeBytes ?? null,
            url: parsed.url ?? null,
            storageKey: parsed.storageKey ?? null,
            source: parsed.source,
          },
        })
        return toAsset(row)
      },
      async clear() {
        await prisma.asset.deleteMany()
      },
    },
    tags: {
      async listByBrand(brandId) {
        const rows = await prisma.tag.findMany({ where: { brandId } })
        return rows.map(toTag)
      },
      async getById(id) {
        const row = await prisma.tag.findUnique({ where: { id } })
        return row ? toTag(row) : null
      },
      async upsert(tag) {
        const parsed = tagSchema.parse(tag)
        const row = await prisma.tag.upsert({
          where: { id: parsed.id },
          create: parsed,
          update: { name: parsed.name, color: parsed.color ?? null },
        })
        return toTag(row)
      },
      async clear() {
        await prisma.tag.deleteMany()
      },
    },
    backup: {
      async exportBackup() {
        const workspace = await prisma.workspace.findFirst({ orderBy: { createdAt: 'asc' } })
        if (!workspace) throw new Error('No workspace available to export')
        const records: BackupRecords = {
          workspace: toWorkspace(workspace),
          brands: (await prisma.brand.findMany()).map(toBrand),
          posts: (await prisma.post.findMany()).map(toPost),
          metricSnapshots: (await prisma.metricSnapshot.findMany()).map(toMetricSnapshot),
          creators: (await prisma.creator.findMany()).map(toCreator),
          campaigns: (await prisma.campaign.findMany()).map(toCampaign),
          assets: (await prisma.asset.findMany()).map(toAsset),
          tags: (await prisma.tag.findMany()).map(toTag),
        }
        return records
      },
      previewBackup(backup) {
        return {
          brands: backup.brands.length,
          posts: backup.posts.length,
          metricSnapshots: backup.metricSnapshots.length,
          creators: backup.creators.length,
          campaigns: backup.campaigns.length,
          assets: backup.assets.length,
          tags: backup.tags.length,
        }
      },
      async snapshotCreatorIntel() {
        return snapshotCreatorIntelRecords(prisma)
      },
      async restoreCreatorIntelSnapshot(snapshot) {
        await prisma.$transaction(async (tx) => {
          await restoreCreatorIntelRecords(tx, snapshot)
        })
      },
      async restoreBackup(backup) {
        await prisma.$transaction(async (tx) => {
          await deleteCreatorIntelRecords(tx)
          await tx.metricSnapshot.deleteMany()
          await tx.post.deleteMany()
          await tx.contentGroup.deleteMany()
          await tx.creator.deleteMany()
          await tx.campaign.deleteMany()
          await tx.asset.deleteMany()
          await tx.tag.deleteMany()
          await tx.brand.deleteMany()
          await tx.workspace.deleteMany()

          await tx.workspace.create({
            data: {
              id: backup.workspace.id,
              name: backup.workspace.name,
              timezone: backup.workspace.timezone,
              weekStartDay: backup.workspace.weekStartDay,
              createdAt: new Date(backup.workspace.createdAt),
              updatedAt: new Date(backup.workspace.updatedAt),
            },
          })
          for (const brand of backup.brands) {
            await tx.brand.create({
              data: {
                id: brand.id,
                workspaceId: brand.workspaceId,
                name: brand.name,
                createdAt: new Date(brand.createdAt),
                updatedAt: new Date(brand.updatedAt),
              },
            })
          }
          const groupIds = new Set(
            backup.posts.map((post) => post.contentGroupId).filter((id): id is string => Boolean(id)),
          )
          for (const groupId of groupIds) {
            const sample = backup.posts.find((post) => post.contentGroupId === groupId)!
            await tx.contentGroup.create({
              data: {
                id: groupId,
                workspaceId: sample.workspaceId,
                brandId: sample.brandId,
                createdAt: new Date(sample.createdAt),
                updatedAt: new Date(sample.updatedAt),
              },
            })
          }
          for (const creator of backup.creators) {
            await tx.creator.create({
              data: {
                id: creator.id,
                workspaceId: creator.workspaceId,
                brandId: creator.brandId,
                name: creator.name,
                email: creator.email ?? null,
                avatarUrl: creator.avatarUrl ?? null,
                roleLabel: creator.roleLabel ?? null,
                platformHandles: creator.platformHandles ?? undefined,
                notes: creator.notes ?? null,
                createdAt: new Date(creator.createdAt),
                updatedAt: new Date(creator.updatedAt),
                deletedAt: toDate(creator.deletedAt),
              },
            })
          }
          for (const campaign of backup.campaigns) {
            await tx.campaign.create({
              data: {
                id: campaign.id,
                workspaceId: campaign.workspaceId,
                brandId: campaign.brandId,
                name: campaign.name,
                objective: campaign.objective ?? null,
                startDate: toDate(campaign.startDate),
                endDate: toDate(campaign.endDate),
                status: campaign.status,
                createdAt: new Date(campaign.createdAt),
                updatedAt: new Date(campaign.updatedAt),
              },
            })
          }
          for (const asset of backup.assets) {
            await tx.asset.create({
              data: {
                id: asset.id,
                workspaceId: asset.workspaceId,
                brandId: asset.brandId,
                name: asset.name,
                type: asset.type,
                mimeType: asset.mimeType ?? null,
                sizeBytes: asset.sizeBytes ?? null,
                url: asset.url ?? null,
                storageKey: asset.storageKey ?? null,
                source: asset.source,
                createdAt: new Date(asset.createdAt),
              },
            })
          }
          for (const tag of backup.tags) {
            await tx.tag.create({ data: tag })
          }
          for (const post of backup.posts) {
            await tx.post.create({ data: postWriteData(postSchema.parse(post)) })
          }
          for (const snapshot of backup.metricSnapshots) {
            const parsed = metricSnapshotSchema.parse(snapshot)
            await tx.metricSnapshot.create({
              data: {
                id: parsed.id,
                workspaceId: parsed.workspaceId,
                brandId: parsed.brandId,
                postId: parsed.postId,
                platform: parsed.platform,
                metricKey: parsed.metricKey,
                metricValue: parsed.metricValue,
                source: parsed.source,
                periodStart: toDate(parsed.periodStart),
                periodEnd: toDate(parsed.periodEnd),
                capturedAt: new Date(parsed.capturedAt),
                createdAt: new Date(parsed.createdAt),
                sourceLabel: parsed.sourceLabel ?? null,
              },
            })
          }
        })
      },
    },
  }
}
