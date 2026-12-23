import type { PrismaClient } from '@prisma/client'

import { latestNonNullContentMetrics } from '../src/domain/creatorIntel/analytics.ts'
import {
  generateCreatorIntelInsights,
  type IntelInsightContentInput,
  type IntelInsightFollowerInput,
} from '../src/domain/creatorIntel/insights.ts'
import { ApiError } from './http.ts'

function bigintToString(value: bigint | null | undefined): string | null {
  return value === null || value === undefined ? null : value.toString()
}

export function createCreatorIntelInsightsService(prisma: PrismaClient) {
  return {
    async getInsights(brandId: string) {
      const brand = await prisma.brand.findUnique({ where: { id: brandId } })
      if (!brand) throw new ApiError(404, 'NOT_FOUND', 'Brand not found')

      const accounts = await prisma.creatorPlatformAccount.findMany({
        where: { brandId: brand.id },
      })
      const connectionIds = [
        ...new Set(accounts.map((item) => item.connectionId).filter((id): id is string => Boolean(id))),
      ]
      const connections = await prisma.platformConnection.findMany({
        where: { id: { in: connectionIds }, brandId: brand.id },
      })
      const activeConnections = new Set(
        connections
          .filter((item) => item.status === 'active' && item.revokedAt === null)
          .map((item) => item.id),
      )

      const authorizedAccounts = accounts.filter(
        (account) =>
          account.connectionId !== null &&
          activeConnections.has(account.connectionId) &&
          account.status !== 'unlinked',
      )
      const authorizedAccountIds = new Set(authorizedAccounts.map((item) => item.id))
      const unauthorizedAccountCount = accounts.length - authorizedAccounts.length

      const contents = await prisma.creatorContent.findMany({
        where: {
          brandId: brand.id,
          deletedAt: null,
          platformAccountId: { in: [...authorizedAccountIds] },
        },
      })
      const snapshots = await prisma.creatorContentMetricSnapshot.findMany({
        where: { contentId: { in: contents.map((item) => item.id) } },
        orderBy: { capturedAt: 'desc' },
      })
      const snapshotsByContent = new Map<string, typeof snapshots>()
      for (const snapshot of snapshots) {
        const list = snapshotsByContent.get(snapshot.contentId) ?? []
        list.push(snapshot)
        snapshotsByContent.set(snapshot.contentId, list)
      }

      const creators = await prisma.creator.findMany({
        where: { brandId: brand.id, deletedAt: null },
      })
      const creatorName = new Map(creators.map((item) => [item.id, item.name]))

      const contentInputs: IntelInsightContentInput[] = contents.map((content) => {
        const contentSnapshots = snapshotsByContent.get(content.id) ?? []
        const metrics = latestNonNullContentMetrics(
          contentSnapshots.map((snapshot) => ({
            capturedAt: snapshot.capturedAt.toISOString(),
            captureBucket: snapshot.captureBucket,
            views: bigintToString(snapshot.views),
            reach: bigintToString(snapshot.reach),
            impressions: bigintToString(snapshot.impressions),
            likes: bigintToString(snapshot.likes),
            comments: bigintToString(snapshot.comments),
            shares: bigintToString(snapshot.shares),
            saves: bigintToString(snapshot.saves),
          })),
        )
        const latest = contentSnapshots[0]
        return {
          id: content.id,
          title: content.title,
          creatorId: content.creatorId,
          creatorName: creatorName.get(content.creatorId) ?? content.creatorId,
          platform: content.platform,
          views: metrics.views,
          likes: metrics.likes,
          source: latest?.source ?? 'authorized_intel_snapshots',
          capturedAt: latest?.capturedAt.toISOString() ?? null,
        }
      })

      const accountSnapshots = await prisma.creatorAccountMetricSnapshot.findMany({
        where: { platformAccountId: { in: [...authorizedAccountIds] } },
        orderBy: { capturedAt: 'desc' },
      })
      const latestFollowers = new Map<string, (typeof accountSnapshots)[number]>()
      for (const snapshot of accountSnapshots) {
        if (latestFollowers.has(snapshot.platformAccountId)) continue
        if (snapshot.followerCount !== null) {
          latestFollowers.set(snapshot.platformAccountId, snapshot)
        }
      }
      const followerInputs: IntelInsightFollowerInput[] = authorizedAccounts.map((account) => {
        const snapshot = latestFollowers.get(account.id)
        return {
          accountId: account.id,
          displayName: account.displayName ?? account.handle ?? account.platformUserId,
          followerCount: bigintToString(snapshot?.followerCount ?? null),
          source: snapshot?.source ?? 'authorized_intel_snapshots',
          capturedAt: snapshot?.capturedAt.toISOString() ?? null,
        }
      })

      const generatedAt = new Date().toISOString()
      const insights = generateCreatorIntelInsights({
        generatedAt,
        authorizedAccountCount: authorizedAccounts.length,
        unauthorizedAccountCount,
        contents: contentInputs,
        followers: followerInputs,
      })

      return {
        brandId: brand.id,
        generatedAt,
        provider: 'local-intel-rules-v1',
        source: 'authorized_intel_snapshots',
        authorizedAccountCount: authorizedAccounts.length,
        unauthorizedAccountCount,
        contentCount: contentInputs.length,
        insights,
      }
    },
  }
}
