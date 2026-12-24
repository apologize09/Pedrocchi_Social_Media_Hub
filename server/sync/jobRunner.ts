import type { Prisma, PrismaClient } from '@prisma/client'

import { createId } from '../../src/domain/ids.ts'
import type { IntelPlatform } from '../../src/domain/creatorIntel/types.ts'
import { ApiError } from '../http.ts'
import { readConnectionAccessToken } from '../platformAuth.ts'
import { CollectError, collectAuthorizedPage } from '../providers/authorizedCollect.ts'
import { fetchPublicCreatorWorks } from '../publicWorksFetch.ts'
import type { PublicWorkItem, PublicWorksSnapshot } from '../../src/domain/creatorIntel/publicWorks.ts'

const LEASE_MS = 60_000
const DEFAULT_MAX_ATTEMPTS = 5
const ACTIVE_STATUSES = ['queued', 'running', 'retry_wait'] as const

export function captureBucket(at = new Date()): string {
  return at.toISOString().slice(0, 13)
}

function bigintOrNull(value: number | null): bigint | null {
  return value === null ? null : BigInt(Math.trunc(value))
}

function publicJob(row: {
  id: string
  brandId: string
  creatorId: string | null
  platformAccountId: string | null
  platform: string | null
  jobType: string
  status: string
  attempt: number
  pageCursor: string | null
  errorCode: string | null
  errorMessage: string | null
  createdAt: Date
  updatedAt: Date
  finishedAt: Date | null
}) {
  return {
    id: row.id,
    brandId: row.brandId,
    creatorId: row.creatorId,
    platformAccountId: row.platformAccountId,
    platform: row.platform,
    jobType: row.jobType,
    status: row.status,
    attempt: row.attempt,
    pageCursor: row.pageCursor,
    errorCode: row.errorCode,
    errorMessage: row.errorMessage,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    finishedAt: row.finishedAt?.toISOString() ?? null,
  }
}

async function writeLog(
  prisma: PrismaClient,
  job: { id: string; workspaceId: string; brandId: string },
  level: string,
  message: string,
  details?: Prisma.InputJsonValue,
) {
  await prisma.creatorSyncLog.create({
    data: {
      id: createId(),
      jobId: job.id,
      workspaceId: job.workspaceId,
      brandId: job.brandId,
      level,
      message,
      detailsJson: details,
      createdAt: new Date(),
    },
  })
}

export function createSyncJobService(prisma: PrismaClient) {
  return {
    async enqueue(input: {
      brandId: string
      platformAccountId: string
      jobType?: string
    }) {
      const account = await prisma.creatorPlatformAccount.findUnique({
        where: { id: input.platformAccountId },
      })
      if (!account || account.brandId !== input.brandId) {
        throw new ApiError(404, 'NOT_FOUND', 'Platform account not found')
      }
      const jobType = input.jobType ?? 'sync_account'
      const existing = await prisma.creatorSyncJob.findFirst({
        where: {
          platformAccountId: account.id,
          jobType,
          status: { in: [...ACTIVE_STATUSES] },
        },
      })
      if (existing) return publicJob(existing)

      const connection = account.connectionId
        ? await prisma.platformConnection.findUnique({ where: { id: account.connectionId } })
        : null
      const authorized = Boolean(connection && connection.status === 'active' && connection.accessTokenCipher)
      const now = new Date()
      const bucket = captureBucket(now)
      const job = await prisma.creatorSyncJob.create({
        data: {
          id: createId(),
          workspaceId: account.workspaceId,
          brandId: account.brandId,
          creatorId: account.creatorId,
          platformAccountId: account.id,
          platform: account.platform,
          targetKey: account.id,
          jobType,
          status: 'queued',
          attempt: 0,
          maxAttempts: DEFAULT_MAX_ATTEMPTS,
          idempotencyKey: `${account.id}:${jobType}:${bucket}:${createId()}`,
          errorCode: null,
          errorMessage: null,
          createdAt: now,
          updatedAt: now,
          finishedAt: null,
        },
      })
      await writeLog(
        prisma,
        job,
        'info',
        authorized ? 'Authorized sync job queued' : 'Public works sync job queued',
      )
      return publicJob(job)
    },

    async list(brandId: string) {
      const rows = await prisma.creatorSyncJob.findMany({
        where: { brandId },
        orderBy: { createdAt: 'desc' },
        take: 50,
      })
      return rows.map(publicJob)
    },

    async listLogs(jobId: string, brandId: string) {
      const job = await prisma.creatorSyncJob.findUnique({ where: { id: jobId } })
      if (!job || job.brandId !== brandId) {
        throw new ApiError(404, 'NOT_FOUND', 'Sync job not found')
      }
      const rows = await prisma.creatorSyncLog.findMany({
        where: { jobId: job.id, brandId },
        orderBy: { createdAt: 'asc' },
      })
      return rows.map((row) => {
        const details =
          row.detailsJson && typeof row.detailsJson === 'object' && !Array.isArray(row.detailsJson)
            ? (row.detailsJson as { code?: unknown })
            : null
        return {
          id: row.id,
          jobId: row.jobId,
          level: row.level,
          message: row.message,
          code: typeof details?.code === 'string' ? details.code : null,
          createdAt: row.createdAt.toISOString(),
        }
      })
    },

    async retry(jobId: string, brandId: string) {
      const job = await prisma.creatorSyncJob.findUnique({ where: { id: jobId } })
      if (!job || job.brandId !== brandId) {
        throw new ApiError(404, 'NOT_FOUND', 'Sync job not found')
      }
      if ((ACTIVE_STATUSES as readonly string[]).includes(job.status)) {
        return publicJob(job)
      }
      if (!job.platformAccountId) {
        throw new ApiError(409, 'CONFLICT', 'Sync job has no platform account to retry')
      }
      const next = await this.enqueue({
        brandId,
        platformAccountId: job.platformAccountId,
        jobType: job.jobType,
      })
      const created = await prisma.creatorSyncJob.findUnique({ where: { id: next.id } })
      if (created) {
        await writeLog(prisma, created, 'info', `Retry requested from job ${job.id}`)
      }
      return next
    },
  }
}

export function createSyncJobRunner(prisma: PrismaClient, workerId = `worker-${createId()}`) {
  async function claimNext() {
    const now = new Date()
    const candidate = await prisma.creatorSyncJob.findFirst({
      where: {
        status: { in: ['queued', 'running', 'retry_wait'] },
        OR: [{ nextRunAt: null }, { nextRunAt: { lte: now } }],
        AND: [
          {
            OR: [{ leaseUntil: null }, { leaseUntil: { lt: now } }, { lockedBy: workerId }],
          },
        ],
      },
      orderBy: { createdAt: 'asc' },
    })
    if (!candidate) return null

    const claimed = await prisma.creatorSyncJob.updateMany({
      where: {
        id: candidate.id,
        status: { in: ['queued', 'running', 'retry_wait'] },
        OR: [{ leaseUntil: null }, { leaseUntil: { lt: now } }, { lockedBy: workerId }],
      },
      data: {
        status: 'running',
        lockedBy: workerId,
        leaseUntil: new Date(now.getTime() + LEASE_MS),
        heartbeatAt: now,
        startedAt: candidate.startedAt ?? now,
        lastAttemptAt: now,
        attempt: { increment: 1 },
        updatedAt: now,
      },
    })
    if (claimed.count !== 1) return null
    return prisma.creatorSyncJob.findUnique({ where: { id: candidate.id } })
  }

  async function heartbeat(jobId: string) {
    await prisma.creatorSyncJob.updateMany({
      where: { id: jobId, lockedBy: workerId, status: 'running' },
      data: {
        leaseUntil: new Date(Date.now() + LEASE_MS),
        heartbeatAt: new Date(),
        updatedAt: new Date(),
      },
    })
  }

  async function finish(
    jobId: string,
    data: {
      status: string
      errorCode?: string | null
      errorMessage?: string | null
      nextRunAt?: Date | null
      pageCursor?: string | null
    },
  ) {
    const now = new Date()
    await prisma.creatorSyncJob.updateMany({
      where: { id: jobId, lockedBy: workerId },
      data: {
        status: data.status,
        errorCode: data.errorCode ?? null,
        errorMessage: data.errorMessage ?? null,
        nextRunAt: data.nextRunAt ?? null,
        pageCursor: data.pageCursor === undefined ? undefined : data.pageCursor,
        lockedBy: data.status === 'queued' || data.status === 'retry_wait' ? null : workerId,
        leaseUntil: data.status === 'queued' || data.status === 'retry_wait' ? null : undefined,
        finishedAt: ['succeeded', 'failed', 'blocked'].includes(data.status) ? now : null,
        updatedAt: now,
      },
    })
  }

  async function persistPage(input: {
    account: {
      id: string
      workspaceId: string
      brandId: string
      creatorId: string
      platform: string
    }
    bucket: string
    page: Awaited<ReturnType<typeof collectAuthorizedPage>>
  }) {
    const now = new Date()
    if (input.page.profile) {
      await prisma.creatorPlatformAccount.update({
        where: { id: input.account.id },
        data: {
          handle: input.page.profile.handle,
          displayName: input.page.profile.displayName,
          profileUrl: input.page.profile.profileUrl,
          lastSyncedAt: now,
          lastSyncStatus: 'ok',
          updatedAt: now,
        },
      })
      await prisma.creatorAccountMetricSnapshot.upsert({
        where: {
          platformAccountId_source_captureBucket: {
            platformAccountId: input.account.id,
            source: 'authorized_sync',
            captureBucket: input.bucket,
          },
        },
        create: {
          id: createId(),
          workspaceId: input.account.workspaceId,
          brandId: input.account.brandId,
          platformAccountId: input.account.id,
          capturedAt: now,
          captureBucket: input.bucket,
          source: 'authorized_sync',
          followerCount: bigintOrNull(input.page.profile.followerCount),
          followingCount: bigintOrNull(input.page.profile.followingCount),
          contentCount: bigintOrNull(input.page.profile.contentCount),
          views: bigintOrNull(input.page.profile.views),
          likes: bigintOrNull(input.page.profile.likes),
          createdAt: now,
        },
        update: {
          capturedAt: now,
          followerCount: bigintOrNull(input.page.profile.followerCount),
          followingCount: bigintOrNull(input.page.profile.followingCount),
          contentCount: bigintOrNull(input.page.profile.contentCount),
          views: bigintOrNull(input.page.profile.views),
          likes: bigintOrNull(input.page.profile.likes),
        },
      })
    }

    for (const item of input.page.contents) {
      const existing = await prisma.creatorContent.findUnique({
        where: {
          platformAccountId_platformContentId: {
            platformAccountId: input.account.id,
            platformContentId: item.platformContentId,
          },
        },
      })
      const content = existing
        ? await prisma.creatorContent.update({
            where: { id: existing.id },
            data: {
              title: item.title,
              caption: item.caption,
              permalink: item.permalink,
              thumbnailUrl: item.thumbnailUrl,
              publishedAt: item.publishedAt ? new Date(item.publishedAt) : existing.publishedAt,
              contentType: item.contentType,
              updatedAt: now,
            },
          })
        : await prisma.creatorContent.create({
            data: {
              id: createId(),
              workspaceId: input.account.workspaceId,
              brandId: input.account.brandId,
              creatorId: input.account.creatorId,
              platformAccountId: input.account.id,
              platform: input.account.platform,
              platformContentId: item.platformContentId,
              contentType: item.contentType,
              title: item.title,
              caption: item.caption,
              permalink: item.permalink,
              thumbnailUrl: item.thumbnailUrl,
              publishedAt: item.publishedAt ? new Date(item.publishedAt) : null,
              durationSeconds: item.durationSeconds,
              createdAt: now,
              updatedAt: now,
            },
          })

      await prisma.creatorContentMetricSnapshot.upsert({
        where: {
          contentId_source_captureBucket: {
            contentId: content.id,
            source: 'authorized_sync',
            captureBucket: input.bucket,
          },
        },
        create: {
          id: createId(),
          workspaceId: input.account.workspaceId,
          brandId: input.account.brandId,
          contentId: content.id,
          capturedAt: now,
          captureBucket: input.bucket,
          source: 'authorized_sync',
          views: bigintOrNull(item.views),
          reach: bigintOrNull(item.reach),
          impressions: bigintOrNull(item.impressions),
          likes: bigintOrNull(item.likes),
          comments: bigintOrNull(item.comments),
          shares: bigintOrNull(item.shares),
          saves: bigintOrNull(item.saves),
          watchTimeSeconds: item.watchTimeSeconds,
          createdAt: now,
        },
        update: {
          capturedAt: now,
          views: bigintOrNull(item.views),
          reach: bigintOrNull(item.reach),
          impressions: bigintOrNull(item.impressions),
          likes: bigintOrNull(item.likes),
          comments: bigintOrNull(item.comments),
          shares: bigintOrNull(item.shares),
          saves: bigintOrNull(item.saves),
          watchTimeSeconds: item.watchTimeSeconds,
        },
      })
    }
  }

  async function runJob(job: NonNullable<Awaited<ReturnType<typeof claimNext>>>) {
    if (!job.platformAccountId) {
      await finish(job.id, { status: 'failed', errorCode: 'NOT_FOUND', errorMessage: 'Job has no account' })
      return
    }
    const account = await prisma.creatorPlatformAccount.findUnique({ where: { id: job.platformAccountId } })
    if (!account) {
      await finish(job.id, { status: 'failed', errorCode: 'NOT_FOUND', errorMessage: 'Account missing' })
      return
    }
    const connection = account.connectionId
      ? await prisma.platformConnection.findUnique({ where: { id: account.connectionId } })
      : null
    const authorizationExpired = Boolean(
      connection?.expiresAt && connection.expiresAt.getTime() <= Date.now(),
    )
    const accessToken =
      account.connectionId && !authorizationExpired
        ? await readConnectionAccessToken(
            prisma,
            account.connectionId,
            account.platform as IntelPlatform,
            account.platformUserId,
          )
        : null
    if (!accessToken) {
      await runPublicWorksJob(job, account)
      return
    }

    const bucket = captureBucket(job.createdAt)
    try {
      await heartbeat(job.id)
      const page = await collectAuthorizedPage({
        platform: account.platform as IntelPlatform,
        platformUserId: account.platformUserId,
        accessToken,
        cursor: job.pageCursor ?? undefined,
      })
      await persistPage({ account, bucket, page })
      if (page.nextCursor) {
        await prisma.creatorPlatformAccount.update({
          where: { id: account.id },
          data: { syncCursor: page.nextCursor, lastSyncJobId: job.id, updatedAt: new Date() },
        })
        await finish(job.id, { status: 'queued', pageCursor: page.nextCursor, nextRunAt: new Date() })
        await writeLog(prisma, job, 'info', 'Saved page cursor and queued next page')
        return
      }
      await prisma.creatorPlatformAccount.update({
        where: { id: account.id },
        data: {
          syncCursor: null,
          lastSyncedAt: new Date(),
          lastSyncStatus: 'ok',
          lastSyncJobId: job.id,
          updatedAt: new Date(),
        },
      })
      await finish(job.id, { status: 'succeeded', pageCursor: null })
      await writeLog(prisma, job, 'info', 'Authorized sync completed')
    } catch (error) {
      const collect = error instanceof CollectError ? error : new CollectError('TRANSIENT', 'Sync failed')
      await writeLog(prisma, job, 'error', collect.message, { code: collect.code })
      if (collect.code === 'UNAUTHORIZED' || collect.code === 'FORBIDDEN' || collect.code === 'UNAVAILABLE') {
        await writeLog(prisma, job, 'warn', 'Authorized collection unavailable, reading public works', {
          code: collect.code,
        })
        await runPublicWorksJob(job, account)
        return
      }
      if (collect.code === 'NOT_FOUND') {
        await finish(job.id, { status: 'failed', errorCode: collect.code, errorMessage: collect.message })
        return
      }
      const refreshed = await prisma.creatorSyncJob.findUnique({ where: { id: job.id } })
      const attempt = refreshed?.attempt ?? job.attempt
      if (attempt >= job.maxAttempts) {
        await finish(job.id, { status: 'failed', errorCode: collect.code, errorMessage: collect.message })
        return
      }
      const delaySeconds =
        collect.code === 'RATE_LIMITED' || collect.code === 'QUOTA_EXCEEDED'
          ? (collect.retryAfterSeconds ?? 60)
          : Math.min(300, 2 ** attempt)
      await finish(job.id, {
        status: 'retry_wait',
        errorCode: collect.code,
        errorMessage: collect.message,
        nextRunAt: new Date(Date.now() + delaySeconds * 1000),
        pageCursor: job.pageCursor,
      })
    }
  }

  async function runPublicWorksJob(
    job: NonNullable<Awaited<ReturnType<typeof claimNext>>>,
    account: {
      id: string
      workspaceId: string
      brandId: string
      creatorId: string
      platform: string
      platformUserId: string
      handle: string | null
      profileUrl: string | null
    },
  ) {
    const bucket = captureBucket(job.createdAt)
    try {
      await heartbeat(job.id)
      const snapshot = await fetchPublicCreatorWorks({
        platform: account.platform as IntelPlatform,
        profileUrl: account.profileUrl,
        handle: account.handle,
        platformUserId: account.platformUserId,
      })
      if (snapshot.fetchStatus === 'login_required' || snapshot.fetchStatus === 'failed' || snapshot.fetchStatus === 'unavailable') {
        const message =
          snapshot.fetchStatus === 'login_required'
            ? 'Public works require login on this platform page'
            : snapshot.failureReason ?? 'Public works list was not visible on the page'
        await writeLog(prisma, job, 'warn', message, { code: snapshot.fetchStatus })
        await prisma.creatorPlatformAccount.update({
          where: { id: account.id },
          data: { lastSyncStatus: snapshot.fetchStatus, lastSyncJobId: job.id, updatedAt: new Date() },
        })
        await finish(job.id, {
          status: 'failed',
          errorCode: snapshot.fetchStatus === 'login_required' ? 'LOGIN_REQUIRED' : 'PUBLIC_WORKS_UNAVAILABLE',
          errorMessage: message,
        })
        return
      }
      await persistPublicWorks({ account, bucket, snapshot })
      await prisma.creatorPlatformAccount.update({
        where: { id: account.id },
        data: {
          lastSyncedAt: new Date(),
          lastSyncStatus: 'ok',
          lastSyncJobId: job.id,
          updatedAt: new Date(),
        },
      })
      await finish(job.id, { status: 'succeeded', pageCursor: null })
      await writeLog(prisma, job, 'info', `Public works sync completed with ${snapshot.items.length} items`)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Public works sync failed'
      await writeLog(prisma, job, 'error', message, { code: 'TRANSIENT' })
      await finish(job.id, { status: 'failed', errorCode: 'TRANSIENT', errorMessage: message })
    }
  }

  async function persistPublicWorks(input: {
    account: {
      id: string
      workspaceId: string
      brandId: string
      creatorId: string
      platform: string
    }
    bucket: string
    snapshot: PublicWorksSnapshot
  }) {
    const now = new Date()
    for (const item of input.snapshot.items) {
      await persistPublicWork(input.account, input.bucket, item, now)
    }
  }

  async function persistPublicWork(
    account: {
      id: string
      workspaceId: string
      brandId: string
      creatorId: string
      platform: string
    },
    bucket: string,
    item: PublicWorkItem,
    now: Date,
  ) {
    const existing = await prisma.creatorContent.findUnique({
      where: {
        platformAccountId_platformContentId: {
          platformAccountId: account.id,
          platformContentId: item.platformContentId,
        },
      },
    })
    const content = existing
      ? await prisma.creatorContent.update({
          where: { id: existing.id },
          data: {
            title: item.title ?? existing.title,
            caption: item.caption ?? existing.caption,
            permalink: item.permalink ?? existing.permalink,
            thumbnailUrl: item.thumbnailUrl ?? existing.thumbnailUrl,
            publishedAt: item.publishedAt ? new Date(item.publishedAt) : existing.publishedAt,
            contentType: item.contentType ?? existing.contentType,
            durationSeconds: item.durationSeconds ?? existing.durationSeconds,
            rawContentJson: item.raw as Prisma.InputJsonValue,
            updatedAt: now,
          },
        })
      : await prisma.creatorContent.create({
          data: {
            id: createId(),
            workspaceId: account.workspaceId,
            brandId: account.brandId,
            creatorId: account.creatorId,
            platformAccountId: account.id,
            platform: account.platform,
            platformContentId: item.platformContentId,
            contentType: item.contentType,
            title: item.title,
            caption: item.caption,
            permalink: item.permalink,
            thumbnailUrl: item.thumbnailUrl,
            publishedAt: item.publishedAt ? new Date(item.publishedAt) : null,
            durationSeconds: item.durationSeconds,
            rawContentJson: item.raw as Prisma.InputJsonValue,
            createdAt: now,
            updatedAt: now,
          },
        })

    const previous = await prisma.creatorContentMetricSnapshot.findFirst({
      where: { contentId: content.id },
      orderBy: { capturedAt: 'desc' },
    })
    await prisma.creatorContentMetricSnapshot.upsert({
      where: {
        contentId_source_captureBucket: {
          contentId: content.id,
          source: 'public_page',
          captureBucket: bucket,
        },
      },
      create: {
        id: createId(),
        workspaceId: account.workspaceId,
        brandId: account.brandId,
        contentId: content.id,
        capturedAt: now,
        captureBucket: bucket,
        source: 'public_page',
        views: bigintOrNull(item.views) ?? previous?.views ?? null,
        likes: bigintOrNull(item.likes) ?? previous?.likes ?? null,
        comments: bigintOrNull(item.comments) ?? previous?.comments ?? null,
        rawMetricsJson: {
          views: item.views,
          likes: item.likes,
          comments: item.comments,
          publishedText: item.publishedText,
        },
        createdAt: now,
      },
      update: {
        capturedAt: now,
        views: bigintOrNull(item.views) ?? previous?.views ?? null,
        likes: bigintOrNull(item.likes) ?? previous?.likes ?? null,
        comments: bigintOrNull(item.comments) ?? previous?.comments ?? null,
        rawMetricsJson: {
          views: item.views,
          likes: item.likes,
          comments: item.comments,
          publishedText: item.publishedText,
        },
      },
    })
  }

  return {
    workerId,
    async runOnce() {
      const job = await claimNext()
      if (!job) return null
      await runJob(job)
      return job.id
    },
    start(intervalMs = 2000) {
      const timer = setInterval(() => {
        void this.runOnce()
      }, intervalMs)
      timer.unref?.()
      return () => clearInterval(timer)
    },
  }
}
