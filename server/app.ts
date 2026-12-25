import cors from '@fastify/cors'
import Fastify from 'fastify'
import { z } from 'zod'

import { bootstrapLocalWorkspace } from '../src/application/workspace/bootstrapLocalWorkspace.ts'
import { PLATFORMS } from '../src/domain/enums/index.ts'
import {
  computeMetricTotals,
  indexSnapshotsByPost,
} from '../src/domain/metrics/aggregate.ts'
import {
  assetSchema,
  brandSchema,
  campaignSchema,
  creatorSchema,
  metricSnapshotSchema,
  tagSchema,
  workspaceSchema,
} from '../src/domain/schemas/entities.ts'
import { createCreatorDiscoveryService } from './creatorDiscovery.ts'
import { createCreatorIntelAnalyticsService } from './creatorIntelAnalytics.ts'
import { createCreatorIntelInsightsService } from './creatorIntelInsights.ts'
import { createCreatorIntelCapabilitiesPort } from './creatorIntelCapabilities.ts'
import { createPlatformAuthService } from './platformAuth.ts'
import { readPlatformOauthSettings, savePlatformOauthSettings } from './platformOauthSettings.ts'
import { createSyncJobService } from './sync/jobRunner.ts'
import { serverEnv } from './env.ts'
import { ApiError, ok, sendError } from './http.ts'
import { isAllowedLocalOrigin } from './localOrigin.ts'
import { getMigrationStatus, migrateBackupToSqlite, migrationLogLine } from './migration.ts'
import { enableSqliteForeignKeys, getPrisma } from './prisma.ts'
import { createPrismaRepositories } from './repositories.ts'

const postListQuerySchema = z.object({
  workspaceId: z.string().min(1),
  brandId: z.string().min(1).optional(),
  includeDeleted: z
    .union([z.literal('true'), z.literal('false'), z.boolean()])
    .optional()
    .transform((value) => value === true || value === 'true'),
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().optional(),
  status: z.string().optional(),
  platform: z.string().optional(),
  search: z.string().optional(),
})

export async function buildServer() {
  const app = Fastify({ logger: process.env.VITEST ? false : true })
  await app.register(cors, { origin: true })

  const prisma = getPrisma()
  await enableSqliteForeignKeys(prisma)
  const repos = createPrismaRepositories(prisma)
  const creatorIntel = createCreatorIntelCapabilitiesPort(prisma)
  const discovery = createCreatorDiscoveryService(prisma)
  const platformAuth = createPlatformAuthService(prisma)
  const syncJobs = createSyncJobService(prisma)
  const intelAnalytics = createCreatorIntelAnalyticsService(prisma)
  const intelInsights = createCreatorIntelInsightsService(prisma)

  app.addHook('onRequest', async (request, reply) => {
    const intelPath =
      request.url.startsWith('/api/creator-intel') ||
      request.url.startsWith('/api/creator-discovery') ||
      request.url.startsWith('/api/platform-authorizations') ||
      request.url.startsWith('/api/platform-oauth') ||
      request.url.startsWith('/api/creator-sync') ||
      /\/api\/creators\/[^/]+\/accounts/.test(request.url) ||
      /\/api\/creators\/[^/]+\/contents/.test(request.url) ||
      request.url.startsWith('/api/creator-contents') ||
      request.url.startsWith('/api/creator-accounts')
    if (!intelPath) return
    const origin = request.headers.origin
    if (!isAllowedLocalOrigin(typeof origin === 'string' ? origin : undefined)) {
      return reply.status(403).send({
        ok: false,
        error: { code: 'FORBIDDEN', message: 'Creator intelligence APIs accept local origins only' },
      })
    }
  })

  app.setErrorHandler((error, _request, reply) => sendError(reply, error))

  app.get('/api/health', async () =>
    ok({
      status: 'ok',
      storage: 'sqlite',
    }),
  )

  app.get('/api/platforms', async () => ok(PLATFORMS))

  app.get('/api/platform-oauth/settings', async () => ok(readPlatformOauthSettings()))

  app.put('/api/platform-oauth/settings', async (request) => {
    const body = z
      .object({
        youtubeApiKey: z.string().optional(),
        googleClientId: z.string().optional(),
        googleClientSecret: z.string().optional(),
        metaClientId: z.string().optional(),
        metaClientSecret: z.string().optional(),
        tiktokClientId: z.string().optional(),
        tiktokClientSecret: z.string().optional(),
        tokenEncryptionKey: z.string().optional(),
        generateVaultKey: z.boolean().optional(),
        confirmRotateVault: z.boolean().optional(),
        oauthRedirectUri: z.string().optional(),
        oauthSuccessRedirect: z.string().optional(),
      })
      .parse(request.body)
    return ok(savePlatformOauthSettings(body))
  })

  app.get('/api/creator-intel/capabilities', async (request) => {
    const query = z.object({ brandId: z.string().min(1) }).parse(request.query)
    return ok(await creatorIntel.getCapabilities(query.brandId))
  })

  app.post('/api/creator-discovery/search', async (request) => {
    const body = z
      .object({
        brandId: z.string().min(1),
        platform: z.enum(['youtube', 'instagram', 'facebook', 'tiktok']),
        query: z.string().min(1),
        cursor: z.string().min(1).optional(),
        pageSize: z.coerce.number().int().positive().max(50).optional(),
      })
      .parse(request.body)
    return ok(await discovery.search(body))
  })

  app.post('/api/creator-discovery/import-url', async (request) => {
    const body = z
      .object({
        brandId: z.string().min(1),
        url: z.string().min(1),
        platform: z.enum(['youtube', 'instagram', 'facebook', 'tiktok']).optional(),
      })
      .parse(request.body)
    return ok(await discovery.importUrl(body))
  })

  app.post('/api/creator-discovery/profile-preview', async (request) => {
    const body = z
      .object({
        brandId: z.string().min(1),
        url: z.string().min(1),
      })
      .parse(request.body)
    return ok(await discovery.previewPublicProfile(body))
  })

  app.get('/api/creator-discovery/candidates', async (request) => {
    const query = z
      .object({
        brandId: z.string().min(1),
        status: z.string().min(1).optional(),
        page: z.coerce.number().int().positive().optional(),
        pageSize: z.coerce.number().int().positive().optional(),
      })
      .parse(request.query)
    return ok(await discovery.listCandidates(query))
  })

  app.post('/api/creator-discovery/candidates/:id/accept', async (request) => {
    const { id } = request.params as { id: string }
    const body = z
      .object({
        brandId: z.string().min(1),
        creatorId: z.string().min(1),
      })
      .parse(request.body)
    return ok(await discovery.acceptCandidate({ id, ...body }))
  })

  app.post('/api/creator-discovery/candidates/:id/reject', async (request) => {
    const { id } = request.params as { id: string }
    const body = z.object({ brandId: z.string().min(1) }).parse(request.body)
    return ok(await discovery.rejectCandidate({ id, brandId: body.brandId }))
  })

  app.post('/api/creator-discovery/candidates/:id/delete', async (request) => {
    const { id } = request.params as { id: string }
    const body = z.object({ brandId: z.string().min(1) }).parse(request.body)
    return ok(await discovery.deleteCandidate({ id, brandId: body.brandId }))
  })

  app.get('/api/creators/:id/accounts', async (request) => {
    const { id } = request.params as { id: string }
    const query = z.object({ brandId: z.string().min(1) }).parse(request.query)
    return ok(await discovery.listCreatorAccounts({ creatorId: id, brandId: query.brandId }))
  })

  app.post('/api/platform-authorizations/:provider/start', async (request) => {
    const { provider } = request.params as { provider: string }
    const body = z
      .object({
        brandId: z.string().min(1),
        redirectUri: z.string().min(1).optional(),
      })
      .parse(request.body)
    return ok(await platformAuth.start({ provider, ...body }))
  })

  app.get('/api/platform-authorizations/callback', async (request, reply) => {
    const query = z
      .object({
        code: z.string().optional(),
        state: z.string().optional(),
        error: z.string().optional(),
      })
      .parse(request.query)
    try {
      const result = await platformAuth.callback(query)
      const redirect = new URL(serverEnv.oauthSuccessRedirect)
      redirect.searchParams.set('oauth', 'connected')
      redirect.searchParams.set('connectionId', result.connectionId)
      return reply.redirect(redirect.toString())
    } catch {
      const redirect = new URL(serverEnv.oauthSuccessRedirect)
      redirect.searchParams.set('oauth', 'error')
      return reply.redirect(redirect.toString())
    }
  })

  app.get('/api/platform-authorizations', async (request) => {
    const query = z.object({ brandId: z.string().min(1) }).parse(request.query)
    return ok(await platformAuth.list(query.brandId))
  })

  app.get('/api/platform-authorizations/:id/resources', async (request) => {
    const { id } = request.params as { id: string }
    const query = z.object({ brandId: z.string().min(1) }).parse(request.query)
    return ok(await platformAuth.listResources({ connectionId: id, brandId: query.brandId }))
  })

  app.post('/api/platform-authorizations/:id/bind', async (request) => {
    const { id } = request.params as { id: string }
    const body = z
      .object({
        brandId: z.string().min(1),
        creatorId: z.string().min(1),
        platform: z.enum(['youtube', 'instagram', 'facebook', 'tiktok']),
        platformUserId: z.string().min(1),
      })
      .parse(request.body)
    return ok(await platformAuth.bindResource({ connectionId: id, ...body }))
  })

  app.post('/api/platform-authorizations/:id/revoke', async (request) => {
    const { id } = request.params as { id: string }
    const body = z.object({ brandId: z.string().min(1) }).parse(request.body)
    return ok(await platformAuth.revoke({ connectionId: id, brandId: body.brandId }))
  })

  app.post('/api/creator-sync/jobs', async (request) => {
    const body = z
      .object({
        brandId: z.string().min(1),
        platformAccountId: z.string().min(1),
        jobType: z.string().min(1).optional(),
      })
      .parse(request.body)
    return ok(await syncJobs.enqueue(body))
  })

  app.get('/api/creator-sync/jobs', async (request) => {
    const query = z.object({ brandId: z.string().min(1) }).parse(request.query)
    return ok(await syncJobs.list(query.brandId))
  })

  app.get('/api/creator-sync/jobs/:id/logs', async (request) => {
    const { id } = request.params as { id: string }
    const query = z.object({ brandId: z.string().min(1) }).parse(request.query)
    return ok(await syncJobs.listLogs(id, query.brandId))
  })

  app.post('/api/creator-sync/jobs/:id/retry', async (request) => {
    const { id } = request.params as { id: string }
    const body = z.object({ brandId: z.string().min(1) }).parse(request.body)
    return ok(await syncJobs.retry(id, body.brandId))
  })

  app.get('/api/creator-intel/insights', async (request) => {
    const query = z.object({ brandId: z.string().min(1) }).parse(request.query)
    return ok(await intelInsights.getInsights(query.brandId))
  })

  app.get('/api/creator-intel/analytics', async (request) => {
    const query = z
      .object({
        brandId: z.string().min(1),
        platform: z.string().min(1).optional(),
        creatorId: z.string().min(1).optional(),
      })
      .parse(request.query)
    return ok(await intelAnalytics.getAnalytics(query))
  })

  app.get('/api/creator-contents/:id/metrics', async (request) => {
    const { id } = request.params as { id: string }
    const query = z.object({ brandId: z.string().min(1) }).parse(request.query)
    return ok(await intelAnalytics.listContentMetrics(id, query.brandId))
  })

  app.get('/api/creator-accounts/:id/metrics', async (request) => {
    const { id } = request.params as { id: string }
    const query = z.object({ brandId: z.string().min(1) }).parse(request.query)
    return ok(await intelAnalytics.listAccountMetrics(id, query.brandId))
  })

  app.get('/api/creators/:id/contents', async (request) => {
    const { id } = request.params as { id: string }
    const query = z.object({ brandId: z.string().min(1) }).parse(request.query)
    const brand = await prisma.brand.findUnique({ where: { id: query.brandId } })
    if (!brand) throw new ApiError(404, 'NOT_FOUND', 'Brand not found')
    const creator = await prisma.creator.findUnique({ where: { id } })
    if (!creator || creator.brandId !== brand.id) {
      throw new ApiError(404, 'NOT_FOUND', 'Creator not found')
    }
    const contents = await prisma.creatorContent.findMany({
      where: { creatorId: creator.id, brandId: brand.id, deletedAt: null },
      orderBy: { publishedAt: 'desc' },
    })
    const snapshots = await prisma.creatorContentMetricSnapshot.findMany({
      where: { contentId: { in: contents.map((item) => item.id) } },
      orderBy: { capturedAt: 'desc' },
    })
    const latest = new Map<string, (typeof snapshots)[number]>()
    for (const snapshot of snapshots) {
      if (!latest.has(snapshot.contentId)) latest.set(snapshot.contentId, snapshot)
    }
    return ok(
      contents.map((content) => {
        const metrics = latest.get(content.id)
        return {
          id: content.id,
          creatorId: content.creatorId,
          platformAccountId: content.platformAccountId,
          platform: content.platform,
          platformContentId: content.platformContentId,
          title: content.title,
          permalink: content.permalink,
          publishedAt: content.publishedAt?.toISOString() ?? null,
          views: metrics?.views?.toString() ?? null,
          likes: metrics?.likes?.toString() ?? null,
          comments: metrics?.comments?.toString() ?? null,
          reach: metrics?.reach?.toString() ?? null,
          impressions: metrics?.impressions?.toString() ?? null,
        }
      }),
    )
  })

  app.post('/api/creators/:id/accounts', async (request) => {
    const { id } = request.params as { id: string }
    const body = z
      .object({
        brandId: z.string().min(1),
        url: z.string().min(1),
      })
      .parse(request.body)
    return ok(await discovery.bindAccount({ creatorId: id, ...body }))
  })

  app.post('/api/creator-accounts/:accountId/rebind', async (request) => {
    const { accountId } = request.params as { accountId: string }
    const body = z
      .object({
        brandId: z.string().min(1),
        creatorId: z.string().min(1),
      })
      .parse(request.body)
    return ok(await discovery.rebindAccount({ accountId, ...body }))
  })

  app.post('/api/creators/:id/accounts/:accountId/refresh-profile', async (request) => {
    const { id, accountId } = request.params as { id: string; accountId: string }
    const body = z.object({ brandId: z.string().min(1) }).parse(request.body)
    return ok(
      await discovery.refreshPublicProfile({
        creatorId: id,
        accountId,
        brandId: body.brandId,
      }),
    )
  })

  app.get('/api/workspaces', async () => {
    const workspace = await repos.workspaces.getPrimary()
    return ok(workspace ? [workspace] : [])
  })

  app.get('/api/workspaces/primary', async () => ok(await repos.workspaces.getPrimary()))

  app.get('/api/workspaces/:id', async (request) => {
    const { id } = request.params as { id: string }
    const workspace = await repos.workspaces.getById(id)
    if (!workspace) throw new ApiError(404, 'NOT_FOUND', 'Workspace not found')
    return ok(workspace)
  })

  app.put('/api/workspaces/:id', async (request) => {
    const body = workspaceSchema.parse(request.body)
    const { id } = request.params as { id: string }
    if (body.id !== id) throw new ApiError(400, 'ID_MISMATCH', 'Workspace id mismatch')
    return ok(await repos.workspaces.upsert(body))
  })

  app.post('/api/bootstrap', async () => ok(await bootstrapLocalWorkspace(repos)))

  app.get('/api/brands', async (request) => {
    const query = z.object({ workspaceId: z.string().min(1) }).parse(request.query)
    return ok(await repos.brands.listByWorkspace(query.workspaceId))
  })

  app.get('/api/brands/:id', async (request) => {
    const { id } = request.params as { id: string }
    const brand = await repos.brands.getById(id)
    if (!brand) throw new ApiError(404, 'NOT_FOUND', 'Brand not found')
    return ok(brand)
  })

  app.put('/api/brands/:id', async (request) => {
    const body = brandSchema.parse(request.body)
    const { id } = request.params as { id: string }
    if (body.id !== id) throw new ApiError(400, 'ID_MISMATCH', 'Brand id mismatch')
    return ok(await repos.brands.upsert(body))
  })

  app.get('/api/posts', async (request) => {
    const query = postListQuerySchema.parse(request.query)
    return ok(
      await repos.posts.list({
        ...query,
        status: query.status as never,
        platform: query.platform as never,
      }),
    )
  })

  app.get('/api/posts/:id', async (request) => {
    const { id } = request.params as { id: string }
    const post = await repos.posts.getById(id)
    if (!post) throw new ApiError(404, 'NOT_FOUND', 'Post not found')
    return ok(post)
  })

  app.post('/api/posts', async (request) => {
    const body = z
      .object({
        id: z.string().min(1).optional(),
        workspaceId: z.string().min(1),
        brandId: z.string().min(1),
        title: z.string().min(1),
        platform: z.string().min(1),
        contentType: z.string().min(1),
        status: z.string().min(1),
      })
      .passthrough()
      .parse(request.body)
    return ok(await repos.posts.create(body as never))
  })

  app.patch('/api/posts/:id', async (request) => {
    const { id } = request.params as { id: string }
    const body = z.record(z.string(), z.unknown()).parse(request.body ?? {})
    return ok(await repos.posts.update(id, body))
  })

  app.post('/api/posts/soft-delete', async (request) => {
    const body = z.object({ ids: z.array(z.string().min(1)).min(1) }).parse(request.body)
    await repos.posts.softDelete(body.ids)
    return ok({ ids: body.ids })
  })

  app.post('/api/posts/restore', async (request) => {
    const body = z.object({ ids: z.array(z.string().min(1)).min(1) }).parse(request.body)
    await repos.posts.restore(body.ids)
    return ok({ ids: body.ids })
  })

  app.post('/api/posts/:id/duplicate', async (request) => {
    const { id } = request.params as { id: string }
    return ok(await repos.posts.duplicate(id))
  })

  app.post('/api/posts/bulk-update', async (request) => {
    const body = z
      .object({
        ids: z.array(z.string().min(1)).min(1),
        patch: z.record(z.string(), z.unknown()),
      })
      .parse(request.body)
    await repos.posts.bulkUpdate(body.ids, body.patch)
    return ok({ ids: body.ids })
  })

  app.get('/api/metrics', async (request) => {
    const query = z
      .object({
        postId: z.string().min(1).optional(),
        brandId: z.string().min(1).optional(),
      })
      .parse(request.query)
    if (query.postId) return ok(await repos.metricSnapshots.listByPost(query.postId))
    if (query.brandId) return ok(await repos.metricSnapshots.listByBrand(query.brandId))
    throw new ApiError(400, 'VALIDATION_ERROR', 'postId or brandId is required')
  })

  app.post('/api/metrics', async (request) => {
    const body = metricSnapshotSchema.parse(request.body)
    return ok(await repos.metricSnapshots.create(body))
  })

  app.get('/api/creators', async (request) => {
    const query = z
      .object({
        brandId: z.string().min(1),
        includeDeleted: z
          .union([z.literal('true'), z.literal('false')])
          .optional()
          .transform((value) => value === 'true'),
      })
      .parse(request.query)
    return ok(await repos.creators.listByBrand(query.brandId, { includeDeleted: query.includeDeleted }))
  })

  app.get('/api/creators/:id', async (request) => {
    const { id } = request.params as { id: string }
    const creator = await repos.creators.getById(id)
    if (!creator) throw new ApiError(404, 'NOT_FOUND', 'Creator not found')
    return ok(creator)
  })

  app.put('/api/creators/:id', async (request) => {
    const body = creatorSchema.parse(request.body)
    return ok(await repos.creators.upsert(body))
  })

  app.post('/api/creators/:id/soft-delete', async (request) => {
    const { id } = request.params as { id: string }
    await repos.creators.softDelete(id)
    return ok({ id })
  })

  app.get('/api/campaigns', async (request) => {
    const query = z.object({ brandId: z.string().min(1) }).parse(request.query)
    return ok(await repos.campaigns.listByBrand(query.brandId))
  })

  app.get('/api/campaigns/:id', async (request) => {
    const { id } = request.params as { id: string }
    const campaign = await repos.campaigns.getById(id)
    if (!campaign) throw new ApiError(404, 'NOT_FOUND', 'Campaign not found')
    return ok(campaign)
  })

  app.put('/api/campaigns/:id', async (request) => {
    const body = campaignSchema.parse(request.body)
    const { id } = request.params as { id: string }
    if (body.id !== id) throw new ApiError(400, 'ID_MISMATCH', 'Campaign id mismatch')
    return ok(await repos.campaigns.upsert(body))
  })

  app.get('/api/assets', async (request) => {
    const query = z.object({ brandId: z.string().min(1) }).parse(request.query)
    return ok(await repos.assets.listByBrand(query.brandId))
  })

  app.get('/api/assets/:id', async (request) => {
    const { id } = request.params as { id: string }
    const asset = await repos.assets.getById(id)
    if (!asset) throw new ApiError(404, 'NOT_FOUND', 'Asset not found')
    return ok(asset)
  })

  app.put('/api/assets/:id', async (request) => {
    const body = assetSchema.parse(request.body)
    const { id } = request.params as { id: string }
    if (body.id !== id) throw new ApiError(400, 'ID_MISMATCH', 'Asset id mismatch')
    return ok(await repos.assets.upsert(body))
  })

  app.get('/api/tags', async (request) => {
    const query = z.object({ brandId: z.string().min(1) }).parse(request.query)
    return ok(await repos.tags.listByBrand(query.brandId))
  })

  app.get('/api/tags/:id', async (request) => {
    const { id } = request.params as { id: string }
    const tag = await repos.tags.getById(id)
    if (!tag) throw new ApiError(404, 'NOT_FOUND', 'Tag not found')
    return ok(tag)
  })

  app.put('/api/tags/:id', async (request) => {
    const body = tagSchema.parse(request.body)
    const { id } = request.params as { id: string }
    if (body.id !== id) throw new ApiError(400, 'ID_MISMATCH', 'Tag id mismatch')
    return ok(await repos.tags.upsert(body))
  })

  app.get('/api/analytics', async (request) => {
    const query = z.object({ brandId: z.string().min(1) }).parse(request.query)
    const posts = await repos.posts.list({
      workspaceId: (await repos.workspaces.getPrimary())?.id ?? '',
      brandId: query.brandId,
      pageSize: 10_000,
      includeDeleted: false,
    })
    const snapshots = await repos.metricSnapshots.listByBrand(query.brandId)
    const published = posts.items.filter((post) => post.status === 'published')
    const planned = posts.items.filter((post) => post.status !== 'published')
    return ok(
      computeMetricTotals(published, planned, indexSnapshotsByPost(snapshots)),
    )
  })

  app.get('/api/reports', async () =>
    ok({
      persisted: false,
      message: 'Reports are composed on the client from current filters.',
    }),
  )

  app.get('/api/backup', async () => ok(await repos.backup.exportBackup()))

  app.get('/api/backup/intel-snapshot', async () =>
    ok((await repos.backup.snapshotCreatorIntel?.()) ?? null),
  )

  app.post('/api/backup/intel-restore', async (request) => {
    const snapshot = request.body as { records?: Record<string, unknown[]> }
    if (!snapshot?.records) {
      throw new ApiError(400, 'INVALID_BACKUP', 'Creator intelligence snapshot is invalid')
    }
    await repos.backup.restoreCreatorIntelSnapshot?.({ records: snapshot.records })
    return ok({ restored: true })
  })

  app.post('/api/backup/restore', async (request) => {
    const body = request.body as {
      confirmed?: boolean
      backup?: unknown
      workspace?: unknown
    }
    const payload = body.backup ?? body
    if (payload && typeof payload === 'object' && 'creatorPlatformAccounts' in payload) {
      throw new ApiError(
        400,
        'INVALID_BACKUP',
        'JSON backup v2 cannot restore Creator Intelligence tables or tokens',
      )
    }
    if (payload && typeof payload === 'object' && 'schemaVersion' in payload) {
      const parsed = (await import('../src/domain/schemas/entities.ts')).parseWorkspaceBackup(payload)
      if (!parsed.success) {
        throw new ApiError(400, 'INVALID_BACKUP', 'Backup payload is invalid')
      }
      await repos.backup.restoreBackup({
        workspace: parsed.data.workspace,
        brands: parsed.data.brands,
        posts: parsed.data.posts,
        metricSnapshots: parsed.data.metricSnapshots,
        creators: parsed.data.creators,
        campaigns: parsed.data.campaigns,
        assets: parsed.data.assets,
        tags: parsed.data.tags,
      })
    } else {
      await repos.backup.restoreBackup(payload as never)
    }
    return ok(repos.backup.previewBackup(await repos.backup.exportBackup()))
  })

  app.get('/api/migration/status', async () => ok(await getMigrationStatus(prisma)))

  app.post('/api/migration/import', async (request) => {
    const result = await migrateBackupToSqlite(prisma, request.body)
    request.log.info(migrationLogLine(result))
    return ok(result)
  })

  return app
}
