import type { Prisma, PrismaClient } from '@prisma/client'

import { createId } from '../src/domain/ids.ts'
import {
  candidateDedupeKey,
  CreatorIntelUrlError,
  parseCreatorIntelUrl,
  resourceTypeForPlatform,
} from '../src/domain/creatorIntel/urlSafety.ts'
import type { PublicProfileSnapshot } from '../src/domain/creatorIntel/publicProfile.ts'
import type { IntelPlatform, ProviderErrorCode, ProviderResult } from '../src/domain/creatorIntel/types.ts'
import { ApiError } from './http.ts'
import { fetchPublicCreatorProfile } from './publicProfileFetch.ts'
import { getCreatorPlatformProvider } from './providers/index.ts'
import { isActiveCreator, reassignPlatformAccount } from './reassignCreatorAccount.ts'

function throwProviderError(result: ProviderResult<unknown>): never {
  const code = result.errorCode ?? 'UNAVAILABLE'
  const message = result.unavailableReason ?? 'Search is unavailable'
  const statusByCode: Partial<Record<ProviderErrorCode, number>> = {
    INVALID_URL: 400,
    UNAUTHORIZED: 401,
    FORBIDDEN: 403,
    NOT_FOUND: 404,
    RATE_LIMITED: 429,
    QUOTA_EXCEEDED: 429,
    TRANSIENT: 502,
    UNAVAILABLE: 503,
  }
  throw new ApiError(statusByCode[code] ?? 503, code, message)
}

function toCandidate(row: {
  id: string
  workspaceId: string
  brandId: string
  platform: string
  platformUserId: string | null
  dedupeKey: string
  handle: string | null
  displayName: string | null
  profileUrl: string | null
  source: string
  query: string | null
  status: string
  matchedCreatorId: string | null
  createdAt: Date
  updatedAt: Date
  decidedAt: Date | null
}) {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    brandId: row.brandId,
    platform: row.platform,
    platformUserId: row.platformUserId,
    dedupeKey: row.dedupeKey,
    handle: row.handle,
    displayName: row.displayName,
    profileUrl: row.profileUrl,
    source: row.source,
    query: row.query,
    status: row.status,
    matchedCreatorId: row.matchedCreatorId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    decidedAt: row.decidedAt?.toISOString() ?? null,
  }
}

function toAccount(row: {
  id: string
  workspaceId: string
  brandId: string
  creatorId: string
  platform: string
  platformUserId: string
  handle: string | null
  displayName: string | null
  profileUrl: string | null
  avatarUrl?: string | null
  bio?: string | null
  followerCount?: number | null
  followingCount?: number | null
  contentCount?: number | null
  verified?: boolean | null
  profilePublic?: boolean | null
  profileFetchedAt?: Date | null
  profileSource?: string | null
  profileFetchStatus?: string | null
  rawProfileJson?: Prisma.JsonValue | null
  resourceType: string
  status: string
  discoverySource: string
  connectionId?: string | null
  createdAt: Date
  updatedAt: Date
}) {
  const raw =
    row.rawProfileJson && typeof row.rawProfileJson === 'object' && !Array.isArray(row.rawProfileJson)
      ? (row.rawProfileJson as Record<string, unknown>)
      : null
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    brandId: row.brandId,
    creatorId: row.creatorId,
    platform: row.platform,
    platformUserId: row.platformUserId,
    handle: row.handle,
    displayName: row.displayName,
    profileUrl: row.profileUrl,
    avatarUrl: row.avatarUrl ?? null,
    bio: row.bio ?? null,
    followerCount: row.followerCount ?? null,
    followingCount: row.followingCount ?? null,
    contentCount: row.contentCount ?? null,
    verified: row.verified ?? null,
    profilePublic: row.profilePublic ?? null,
    profileFetchedAt: row.profileFetchedAt?.toISOString() ?? null,
    profileSource: row.profileSource ?? null,
    profileFetchStatus: row.profileFetchStatus ?? null,
    profileMissingFields: Array.isArray(raw?.missingFields)
      ? raw.missingFields.filter((item): item is string => typeof item === 'string')
      : [],
    profileFailureReason:
      typeof raw?.failureReason === 'string' ? raw.failureReason : null,
    resourceType: row.resourceType,
    status: row.status,
    discoverySource: row.discoverySource,
    connectionId: row.connectionId ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

async function requireBrand(prisma: PrismaClient, brandId: string) {
  const brand = await prisma.brand.findUnique({ where: { id: brandId } })
  if (!brand) throw new ApiError(404, 'NOT_FOUND', 'Brand not found')
  return brand
}

export function createCreatorDiscoveryService(prisma: PrismaClient) {
  return {
    async search(input: {
      brandId: string
      platform: IntelPlatform
      query: string
      cursor?: string
      pageSize?: number
    }) {
      const brand = await requireBrand(prisma, input.brandId)
      const query = input.query.trim()
      if (!query) throw new ApiError(400, 'VALIDATION_ERROR', 'Search query is required')

      const discovered = await getCreatorPlatformProvider(input.platform).discoverAccounts(
        query,
        { cursor: input.cursor, pageSize: input.pageSize },
        { workspaceId: brand.workspaceId, brandId: brand.id },
      )
      if (!discovered.ok || !discovered.data) throwProviderError(discovered)

      const items = []
      for (const account of discovered.data.items) {
        if (!account.platformUserId) continue
        const dedupeKey = `uid:${account.platformUserId}`
        const existing = await prisma.creatorDiscoveryCandidate.findUnique({
          where: {
            workspaceId_brandId_platform_dedupeKey: {
              workspaceId: brand.workspaceId,
              brandId: brand.id,
              platform: input.platform,
              dedupeKey,
            },
          },
        })
        if (existing) {
          items.push(toCandidate(existing))
          continue
        }

        const now = new Date()
        try {
          const created = await prisma.creatorDiscoveryCandidate.create({
            data: {
              id: createId(),
              workspaceId: brand.workspaceId,
              brandId: brand.id,
              platform: input.platform,
              platformUserId: account.platformUserId,
              dedupeKey,
              handle: account.handle ?? null,
              displayName: account.displayName ?? account.handle ?? account.platformUserId,
              profileUrl: account.profileUrl ?? null,
              source: input.platform === 'youtube' ? 'youtube_search' : 'search',
              query,
              status: 'pending',
              rawCandidateJson: account.raw as unknown as Prisma.InputJsonValue,
              createdAt: now,
              updatedAt: now,
            },
          })
          items.push(toCandidate(created))
        } catch (error) {
          const raced = await prisma.creatorDiscoveryCandidate.findUnique({
            where: {
              workspaceId_brandId_platform_dedupeKey: {
                workspaceId: brand.workspaceId,
                brandId: brand.id,
                platform: input.platform,
                dedupeKey,
              },
            },
          })
          if (raced) {
            items.push(toCandidate(raced))
            continue
          }
          throw error
        }
      }

      return {
        items,
        nextCursor: discovered.data.nextCursor ?? null,
        pageSize: input.pageSize ?? 10,
        query,
        platform: input.platform,
      }
    },

    async importUrl(input: { brandId: string; url: string; platform?: IntelPlatform }) {
      const brand = await requireBrand(prisma, input.brandId)
      let parsed
      try {
        parsed = parseCreatorIntelUrl(input.url, input.platform)
      } catch (error) {
        throw new ApiError(
          400,
          'INVALID_URL',
          error instanceof CreatorIntelUrlError || error instanceof Error
            ? error.message
            : 'URL is invalid',
        )
      }

      const imported = await getCreatorPlatformProvider(parsed.platform).importFromUrl(input.url, {
        workspaceId: brand.workspaceId,
        brandId: brand.id,
      })
      if (!imported.ok || !imported.data) {
        throw new ApiError(
          400,
          imported.errorCode ?? 'INVALID_URL',
          imported.unavailableReason ?? 'URL is invalid',
        )
      }

      const dedupeKey = candidateDedupeKey(parsed)
      const existing = await prisma.creatorDiscoveryCandidate.findUnique({
        where: {
          workspaceId_brandId_platform_dedupeKey: {
            workspaceId: brand.workspaceId,
            brandId: brand.id,
            platform: parsed.platform,
            dedupeKey,
          },
        },
      })
      if (existing) return toCandidate(existing)

      const now = new Date()
      try {
        const created = await prisma.creatorDiscoveryCandidate.create({
          data: {
            id: createId(),
            workspaceId: brand.workspaceId,
            brandId: brand.id,
            platform: parsed.platform,
            platformUserId: parsed.platformUserId ?? null,
            dedupeKey,
            handle: parsed.handle ?? null,
            displayName: parsed.handle ?? parsed.platformUserId ?? null,
            profileUrl: parsed.profileUrl,
            source: 'manual_url',
            query: input.url,
            status: 'pending',
            rawCandidateJson: parsed as unknown as Prisma.InputJsonValue,
            createdAt: now,
            updatedAt: now,
          },
        })
        return toCandidate(created)
      } catch (error) {
        const raced = await prisma.creatorDiscoveryCandidate.findUnique({
          where: {
            workspaceId_brandId_platform_dedupeKey: {
              workspaceId: brand.workspaceId,
              brandId: brand.id,
              platform: parsed.platform,
              dedupeKey,
            },
          },
        })
        if (raced) return toCandidate(raced)
        throw error
      }
    },

    async listCandidates(input: {
      brandId: string
      status?: string
      page?: number
      pageSize?: number
    }) {
      const page = Math.max(1, input.page ?? 1)
      const pageSize = Math.min(100, Math.max(1, input.pageSize ?? 20))
      const brand = await requireBrand(prisma, input.brandId)
      const where = {
        workspaceId: brand.workspaceId,
        brandId: brand.id,
        ...(input.status ? { status: input.status } : {}),
      }
      const [total, rows] = await Promise.all([
        prisma.creatorDiscoveryCandidate.count({ where }),
        prisma.creatorDiscoveryCandidate.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          skip: (page - 1) * pageSize,
          take: pageSize,
        }),
      ])
      return { items: rows.map(toCandidate), total, page, pageSize }
    },

    async acceptCandidate(input: { id: string; brandId: string; creatorId: string }) {
      const brand = await requireBrand(prisma, input.brandId)
      const candidate = await prisma.creatorDiscoveryCandidate.findUnique({ where: { id: input.id } })
      if (!candidate || candidate.brandId !== brand.id) {
        throw new ApiError(404, 'NOT_FOUND', 'Candidate not found')
      }
      if (candidate.status === 'rejected') {
        throw new ApiError(409, 'CONFLICT', 'Rejected candidates cannot be accepted')
      }
      if (!candidate.platformUserId) {
        throw new ApiError(400, 'INVALID_URL', 'Candidate is missing a platform account id')
      }

      const creator = await prisma.creator.findUnique({ where: { id: input.creatorId } })
      if (!creator || creator.brandId !== brand.id || creator.deletedAt) {
        throw new ApiError(404, 'NOT_FOUND', 'Creator not found')
      }

      const preview = candidate.profileUrl
        ? await fetchPublicCreatorProfile(candidate.profileUrl)
        : null
      const account = await upsertBoundAccount({
        prisma,
        brand,
        creatorId: creator.id,
        platform: candidate.platform as IntelPlatform,
        platformUserId: candidate.platformUserId,
        handle: preview?.profile.handle ?? candidate.handle,
        displayName:
          preview?.profile.displayName ?? candidate.displayName ?? candidate.handle,
        profileUrl: candidate.profileUrl,
        discoverySource: candidate.source,
        profile: preview?.profile,
      })

      const now = new Date()
      const updated = await prisma.creatorDiscoveryCandidate.update({
        where: { id: candidate.id },
        data: {
          status: 'accepted',
          matchedCreatorId: creator.id,
          decidedAt: now,
          updatedAt: now,
        },
      })

      return { candidate: toCandidate(updated), account: toAccount(account) }
    },

    async rejectCandidate(input: { id: string; brandId: string }) {
      const brand = await requireBrand(prisma, input.brandId)
      const candidate = await prisma.creatorDiscoveryCandidate.findUnique({ where: { id: input.id } })
      if (!candidate || candidate.brandId !== brand.id) {
        throw new ApiError(404, 'NOT_FOUND', 'Candidate not found')
      }
      const now = new Date()
      const updated = await prisma.creatorDiscoveryCandidate.update({
        where: { id: candidate.id },
        data: { status: 'rejected', decidedAt: now, updatedAt: now },
      })
      return toCandidate(updated)
    },

    async deleteCandidate(input: { id: string; brandId: string }) {
      const brand = await requireBrand(prisma, input.brandId)
      const candidate = await prisma.creatorDiscoveryCandidate.findUnique({ where: { id: input.id } })
      if (!candidate || candidate.brandId !== brand.id) {
        throw new ApiError(404, 'NOT_FOUND', 'Candidate not found')
      }
      await prisma.creatorDiscoveryCandidate.delete({ where: { id: candidate.id } })
      return { id: candidate.id }
    },

    async listCreatorAccounts(input: { creatorId: string; brandId: string }) {
      const brand = await requireBrand(prisma, input.brandId)
      const creator = await prisma.creator.findUnique({ where: { id: input.creatorId } })
      if (!creator || creator.brandId !== brand.id) {
        throw new ApiError(404, 'NOT_FOUND', 'Creator not found')
      }
      const rows = await prisma.creatorPlatformAccount.findMany({
        where: { creatorId: creator.id, brandId: brand.id, workspaceId: brand.workspaceId },
        orderBy: { createdAt: 'desc' },
      })
      return rows.map(toAccount)
    },

    async previewPublicProfile(input: { brandId: string; url: string }) {
      await requireBrand(prisma, input.brandId)
      try {
        return await fetchPublicCreatorProfile(input.url)
      } catch (error) {
        throw new ApiError(
          400,
          'INVALID_URL',
          error instanceof Error ? error.message : 'URL is invalid',
        )
      }
    },

    async bindAccount(input: { creatorId: string; brandId: string; url: string }) {
      const brand = await requireBrand(prisma, input.brandId)
      const creator = await prisma.creator.findUnique({ where: { id: input.creatorId } })
      if (!creator || creator.brandId !== brand.id || creator.deletedAt) {
        throw new ApiError(404, 'NOT_FOUND', 'Creator not found')
      }

      let parsed
      try {
        parsed = parseCreatorIntelUrl(input.url)
      } catch (error) {
        throw new ApiError(
          400,
          'INVALID_URL',
          error instanceof Error ? error.message : 'URL is invalid',
        )
      }
      if (!parsed.platformUserId) {
        throw new ApiError(400, 'INVALID_URL', 'URL is missing a platform account id')
      }

      const preview = await fetchPublicCreatorProfile(parsed.profileUrl)
      const account = await upsertBoundAccount({
        prisma,
        brand,
        creatorId: creator.id,
        platform: parsed.platform,
        platformUserId: parsed.platformUserId,
        handle: preview.profile.handle ?? parsed.handle ?? null,
        displayName:
          preview.profile.displayName ?? parsed.handle ?? parsed.platformUserId,
        profileUrl: parsed.profileUrl,
        discoverySource: 'manual_url',
        profile: preview.profile,
      })
      return toAccount(account)
    },

    async rebindAccount(input: { accountId: string; brandId: string; creatorId: string }) {
      const brand = await requireBrand(prisma, input.brandId)
      const account = await reassignPlatformAccount(prisma, {
        accountId: input.accountId,
        brandId: brand.id,
        creatorId: input.creatorId,
      })
      return toAccount(account)
    },

    async refreshPublicProfile(input: {
      creatorId: string
      accountId: string
      brandId: string
    }) {
      const brand = await requireBrand(prisma, input.brandId)
      const creator = await prisma.creator.findUnique({ where: { id: input.creatorId } })
      if (!creator || creator.brandId !== brand.id || creator.deletedAt) {
        throw new ApiError(404, 'NOT_FOUND', 'Creator not found')
      }
      const account = await prisma.creatorPlatformAccount.findUnique({
        where: { id: input.accountId },
      })
      if (
        !account ||
        account.brandId !== brand.id ||
        account.creatorId !== creator.id ||
        !account.profileUrl
      ) {
        throw new ApiError(404, 'NOT_FOUND', 'Platform account not found')
      }
      const preview = await fetchPublicCreatorProfile(account.profileUrl)
      const updated = await savePublicProfile(prisma, account.id, preview.profile, account)
      return toAccount(updated)
    },
  }
}

async function upsertBoundAccount(input: {
  prisma: PrismaClient
  brand: { id: string; workspaceId: string }
  creatorId: string
  platform: IntelPlatform
  platformUserId: string
  handle: string | null
  displayName: string | null
  profileUrl: string | null
  discoverySource: string
  profile?: PublicProfileSnapshot
}) {
  const existing = await input.prisma.creatorPlatformAccount.findUnique({
    where: {
      workspaceId_brandId_platform_platformUserId: {
        workspaceId: input.brand.workspaceId,
        brandId: input.brand.id,
        platform: input.platform,
        platformUserId: input.platformUserId,
      },
    },
  })
  if (existing) {
    if (existing.creatorId !== input.creatorId) {
      if (await isActiveCreator(input.prisma, existing.creatorId, input.brand.id)) {
        throw new ApiError(409, 'CONFLICT', 'Platform account is already bound to another creator')
      }
      const reassigned = await reassignPlatformAccount(input.prisma, {
        accountId: existing.id,
        brandId: input.brand.id,
        creatorId: input.creatorId,
      })
      if (!input.profile) return reassigned
      return savePublicProfile(input.prisma, reassigned.id, input.profile, reassigned)
    }
    if (!input.profile) return existing
    return savePublicProfile(input.prisma, existing.id, input.profile, existing)
  }

  const now = new Date()
  const created = await input.prisma.creatorPlatformAccount.create({
    data: {
      id: createId(),
      workspaceId: input.brand.workspaceId,
      brandId: input.brand.id,
      creatorId: input.creatorId,
      platform: input.platform,
      platformUserId: input.platformUserId,
      handle: input.handle,
      displayName: input.displayName,
      profileUrl: input.profileUrl,
      resourceType: resourceTypeForPlatform(input.platform),
      status: 'unlinked',
      discoverySource: input.discoverySource,
      createdAt: now,
      updatedAt: now,
    },
  })
  if (!input.profile) return created
  return savePublicProfile(input.prisma, created.id, input.profile, created)
}

async function savePublicProfile(
  prisma: PrismaClient,
  accountId: string,
  profile: PublicProfileSnapshot,
  previous: {
    displayName: string | null
    handle: string | null
    avatarUrl: string | null
    bio: string | null
    followerCount: number | null
    followingCount: number | null
    contentCount: number | null
    verified: boolean | null
    profilePublic: boolean | null
  },
) {
  const keepPrevious = profile.fetchStatus === 'failed' || profile.fetchStatus === 'login_required'
  const now = new Date()
  return prisma.creatorPlatformAccount.update({
    where: { id: accountId },
    data: {
      handle: profile.handle ?? previous.handle,
      displayName: keepPrevious
        ? previous.displayName
        : (profile.displayName ?? previous.displayName),
      avatarUrl: keepPrevious ? previous.avatarUrl : (profile.avatarUrl ?? previous.avatarUrl),
      bio: keepPrevious ? previous.bio : (profile.bio ?? previous.bio),
      followerCount: keepPrevious
        ? previous.followerCount
        : (profile.followerCount ?? previous.followerCount),
      followingCount: keepPrevious
        ? previous.followingCount
        : (profile.followingCount ?? previous.followingCount),
      contentCount: keepPrevious
        ? previous.contentCount
        : (profile.contentCount ?? previous.contentCount),
      verified: keepPrevious ? previous.verified : (profile.verified ?? previous.verified),
      profilePublic: keepPrevious
        ? previous.profilePublic
        : (profile.profilePublic ?? previous.profilePublic),
      profileFetchedAt: now,
      profileSource: profile.source,
      profileFetchStatus: profile.fetchStatus,
      rawProfileJson: profile as unknown as Prisma.InputJsonValue,
      updatedAt: now,
    },
  })
}
