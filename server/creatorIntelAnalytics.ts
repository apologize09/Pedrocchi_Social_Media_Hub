import type { PrismaClient } from '@prisma/client'

import {
  compareNullableMetricDesc,
  INTEL_CONTENT_METRIC_KEYS,
  latestNonNullContentMetrics,
  sumKnownContentMetrics,
  type IntelContentSnapshotInput,
} from '../src/domain/creatorIntel/analytics.ts'
import { ApiError } from './http.ts'

function bigintToString(value: bigint | null | undefined): string | null {
  return value === null || value === undefined ? null : value.toString()
}

function toSnapshotInput(snapshot: {
  capturedAt: Date
  captureBucket: string
  views: bigint | null
  reach: bigint | null
  impressions: bigint | null
  likes: bigint | null
  comments: bigint | null
  shares: bigint | null
  saves: bigint | null
}): IntelContentSnapshotInput {
  return {
    capturedAt: snapshot.capturedAt.toISOString(),
    captureBucket: snapshot.captureBucket,
    views: bigintToString(snapshot.views),
    reach: bigintToString(snapshot.reach),
    impressions: bigintToString(snapshot.impressions),
    likes: bigintToString(snapshot.likes),
    comments: bigintToString(snapshot.comments),
    shares: bigintToString(snapshot.shares),
    saves: bigintToString(snapshot.saves),
  }
}

export interface CreatorIntelAnalyticsQuery {
  brandId: string
  platform?: string
  creatorId?: string
}

export function createCreatorIntelAnalyticsService(prisma: PrismaClient) {
  async function requireBrand(brandId: string) {
    const brand = await prisma.brand.findUnique({ where: { id: brandId } })
    if (!brand) throw new ApiError(404, 'NOT_FOUND', 'Brand not found')
    return brand
  }

  return {
    async getAnalytics(query: CreatorIntelAnalyticsQuery) {
      const brand = await requireBrand(query.brandId)
      const contents = await prisma.creatorContent.findMany({
        where: {
          brandId: brand.id,
          deletedAt: null,
          ...(query.platform ? { platform: query.platform } : {}),
          ...(query.creatorId ? { creatorId: query.creatorId } : {}),
        },
        orderBy: { publishedAt: 'desc' },
      })
      const snapshots = await prisma.creatorContentMetricSnapshot.findMany({
        where: { contentId: { in: contents.map((item) => item.id) } },
        orderBy: { capturedAt: 'desc' },
      })
      const snapshotsByContent = new Map<string, IntelContentSnapshotInput[]>()
      for (const snapshot of snapshots) {
        const list = snapshotsByContent.get(snapshot.contentId) ?? []
        list.push(toSnapshotInput(snapshot))
        snapshotsByContent.set(snapshot.contentId, list)
      }

      const creators = await prisma.creator.findMany({
        where: { brandId: brand.id },
      })
      const creatorById = new Map(creators.map((item) => [item.id, item]))
      const creatorName = (creatorId: string) => creatorById.get(creatorId)?.name ?? creatorId
      const creatorDeleted = (creatorId: string) => {
        const creator = creatorById.get(creatorId)
        return !creator || Boolean(creator.deletedAt)
      }

      const contentRows = contents.map((content) => {
        const metrics = latestNonNullContentMetrics(snapshotsByContent.get(content.id) ?? [])
        return {
          id: content.id,
          creatorId: content.creatorId,
          creatorName: creatorName(content.creatorId),
          creatorDeleted: creatorDeleted(content.creatorId),
          platformAccountId: content.platformAccountId,
          platform: content.platform,
          title: content.title,
          permalink: content.permalink,
          publishedAt: content.publishedAt?.toISOString() ?? null,
          ...metrics,
        }
      })

      const { totals, coverage } = sumKnownContentMetrics(contentRows)

      const byPlatformMap = new Map<string, typeof contentRows>()
      for (const row of contentRows) {
        const list = byPlatformMap.get(row.platform) ?? []
        list.push(row)
        byPlatformMap.set(row.platform, list)
      }
      const byPlatform = [...byPlatformMap.entries()]
        .map(([platform, rows]) => ({
          platform,
          contentCount: rows.length,
          ...sumKnownContentMetrics(rows).totals,
        }))
        .sort((left, right) => compareNullableMetricDesc(left.views, right.views))

      const byCreatorMap = new Map<string, typeof contentRows>()
      for (const row of contentRows) {
        const list = byCreatorMap.get(row.creatorId) ?? []
        list.push(row)
        byCreatorMap.set(row.creatorId, list)
      }
      const byCreator = [...byCreatorMap.entries()]
        .map(([creatorId, rows]) => ({
          creatorId,
          creatorName: creatorName(creatorId),
          creatorDeleted: creatorDeleted(creatorId),
          contentCount: rows.length,
          ...sumKnownContentMetrics(rows).totals,
        }))
        .sort((left, right) => compareNullableMetricDesc(left.views, right.views))

      const topContents = [...contentRows]
        .sort((left, right) => compareNullableMetricDesc(left.views, right.views))
        .slice(0, 10)

      const trendBuckets = new Map<string, Map<string, IntelContentSnapshotInput[]>>()
      for (const snapshot of snapshots) {
        const byContent = trendBuckets.get(snapshot.captureBucket) ?? new Map()
        const list = byContent.get(snapshot.contentId) ?? []
        list.push(toSnapshotInput(snapshot))
        byContent.set(snapshot.contentId, list)
        trendBuckets.set(snapshot.captureBucket, byContent)
      }
      const trend = [...trendBuckets.entries()]
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([captureBucket, byContent]) => ({
          captureBucket,
          ...sumKnownContentMetrics(
            [...byContent.values()].map((rows) => latestNonNullContentMetrics(rows)),
          ).totals,
        }))

      const accounts = await prisma.creatorPlatformAccount.findMany({
        where: {
          brandId: brand.id,
          ...(query.platform ? { platform: query.platform } : {}),
          ...(query.creatorId ? { creatorId: query.creatorId } : {}),
        },
      })
      const brandAccounts = query.creatorId
        ? await prisma.creatorPlatformAccount.findMany({
            where: {
              brandId: brand.id,
              ...(query.platform ? { platform: query.platform } : {}),
            },
          })
        : accounts
      const orphanedAccountRows = brandAccounts.filter((account) => creatorDeleted(account.creatorId))
      const orphanedContents =
        orphanedAccountRows.length === 0
          ? []
          : await prisma.creatorContent.findMany({
              where: {
                brandId: brand.id,
                deletedAt: null,
                platformAccountId: { in: orphanedAccountRows.map((account) => account.id) },
              },
              select: { platformAccountId: true },
            })
      const contentCountByAccount = new Map<string, number>()
      for (const content of orphanedContents) {
        contentCountByAccount.set(
          content.platformAccountId,
          (contentCountByAccount.get(content.platformAccountId) ?? 0) + 1,
        )
      }
      const orphanedAccounts = orphanedAccountRows.map((account) => ({
        id: account.id,
        creatorId: account.creatorId,
        creatorName: creatorName(account.creatorId),
        platform: account.platform,
        handle: account.handle,
        displayName: account.displayName,
        profileUrl: account.profileUrl,
        contentCount: contentCountByAccount.get(account.id) ?? 0,
      }))
      const accountSnapshots = await prisma.creatorAccountMetricSnapshot.findMany({
        where: { platformAccountId: { in: accounts.map((item) => item.id) } },
        orderBy: { capturedAt: 'desc' },
      })
      const latestFollowers = new Map<string, string | null>()
      for (const account of accounts) latestFollowers.set(account.id, null)
      for (const snapshot of accountSnapshots) {
        if (latestFollowers.get(snapshot.platformAccountId) === null && snapshot.followerCount !== null) {
          latestFollowers.set(snapshot.platformAccountId, snapshot.followerCount.toString())
        }
      }
      let followerTotal: string | null = null
      let followerKnown = 0
      for (const value of latestFollowers.values()) {
        if (value === null) continue
        followerKnown += 1
        followerTotal = followerTotal === null ? value : (BigInt(followerTotal) + BigInt(value)).toString()
      }

      return {
        brandId: brand.id,
        contentCount: contentRows.length,
        accountCount: accounts.length,
        totals,
        coverage,
        followerCount: followerTotal,
        followerCoverage: {
          knownCount: followerKnown,
          missingCount: accounts.length - followerKnown,
        },
        byPlatform,
        byCreator,
        topContents,
        orphanedAccounts,
        trend,
        metricKeys: INTEL_CONTENT_METRIC_KEYS,
      }
    },

    async listContentMetrics(contentId: string, brandId: string) {
      const brand = await requireBrand(brandId)
      const content = await prisma.creatorContent.findUnique({ where: { id: contentId } })
      if (!content || content.brandId !== brand.id) {
        throw new ApiError(404, 'NOT_FOUND', 'Content not found')
      }
      const snapshots = await prisma.creatorContentMetricSnapshot.findMany({
        where: { contentId: content.id, brandId: brand.id },
        orderBy: { capturedAt: 'desc' },
      })
      return snapshots.map((snapshot) => ({
        id: snapshot.id,
        contentId: snapshot.contentId,
        capturedAt: snapshot.capturedAt.toISOString(),
        captureBucket: snapshot.captureBucket,
        source: snapshot.source,
        views: bigintToString(snapshot.views),
        reach: bigintToString(snapshot.reach),
        impressions: bigintToString(snapshot.impressions),
        likes: bigintToString(snapshot.likes),
        comments: bigintToString(snapshot.comments),
        shares: bigintToString(snapshot.shares),
        saves: bigintToString(snapshot.saves),
        watchTimeSeconds: snapshot.watchTimeSeconds,
      }))
    },

    async listAccountMetrics(accountId: string, brandId: string) {
      const brand = await requireBrand(brandId)
      const account = await prisma.creatorPlatformAccount.findUnique({ where: { id: accountId } })
      if (!account || account.brandId !== brand.id) {
        throw new ApiError(404, 'NOT_FOUND', 'Account not found')
      }
      const snapshots = await prisma.creatorAccountMetricSnapshot.findMany({
        where: { platformAccountId: account.id, brandId: brand.id },
        orderBy: { capturedAt: 'desc' },
      })
      return snapshots.map((snapshot) => ({
        id: snapshot.id,
        platformAccountId: snapshot.platformAccountId,
        capturedAt: snapshot.capturedAt.toISOString(),
        captureBucket: snapshot.captureBucket,
        source: snapshot.source,
        followerCount: bigintToString(snapshot.followerCount),
        followingCount: bigintToString(snapshot.followingCount),
        contentCount: bigintToString(snapshot.contentCount),
        views: bigintToString(snapshot.views),
        likes: bigintToString(snapshot.likes),
      }))
    },
  }
}

export type CreatorIntelAnalyticsService = ReturnType<typeof createCreatorIntelAnalyticsService>
