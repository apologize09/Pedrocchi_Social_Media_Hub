import { execSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { bootstrapLocalWorkspace } from '../src/application/workspace/bootstrapLocalWorkspace.ts'
import { createId, nowIso } from '../src/domain/ids.ts'
import { buildWorkspaceBackup, restoreWorkspaceBackup } from '../src/application/backup/workspaceBackup.ts'
import { buildServer } from './app.ts'
import { migrateBackupToSqlite } from './migration.ts'
import { disconnectPrisma, enableSqliteForeignKeys, getPrisma } from './prisma.ts'
import { deleteCreatorIntelRecords } from './intelTables.ts'
import { createPrismaRepositories } from './repositories.ts'

const tempDir = mkdtempSync(path.join(tmpdir(), 'pedrocchi-sqlite-'))
const dbFile = path.join(tempDir, 'test.db')

async function resetSqlite() {
  const prisma = getPrisma()
  await deleteCreatorIntelRecords(prisma)
  await prisma.metricSnapshot.deleteMany()
  await prisma.post.deleteMany()
  await prisma.contentGroup.deleteMany()
  await prisma.creator.deleteMany()
  await prisma.campaign.deleteMany()
  await prisma.asset.deleteMany()
  await prisma.tag.deleteMany()
  await prisma.brand.deleteMany()
  await prisma.migrationRun.deleteMany()
  await prisma.workspace.deleteMany()
}

describe('SQLite persistence', () => {
  beforeAll(async () => {
    process.env.DATABASE_URL = `file:${dbFile}`
    execSync('npx prisma migrate deploy', {
      cwd: path.resolve(import.meta.dirname, '..'),
      env: { ...process.env, DATABASE_URL: `file:${dbFile}` },
      stdio: 'pipe',
    })
    await disconnectPrisma()
    await enableSqliteForeignKeys()
  })

  beforeEach(async () => {
    await resetSqlite()
  })

  afterAll(async () => {
    await disconnectPrisma()
    rmSync(tempDir, { recursive: true, force: true })
  })

  it('initializes the SQLite schema and Prisma client', async () => {
    const prisma = getPrisma()
    const tables = await prisma.$queryRawUnsafe<Array<{ name: string }>>(
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name != '_prisma_migrations'",
    )
    expect(tables.map((row) => row.name).sort()).toEqual(
      [
        'assets',
        'brands',
        'campaigns',
        'content_groups',
        'creator_account_metric_snapshots',
        'creator_content_metric_snapshots',
        'creator_contents',
        'creator_discovery_candidates',
        'creator_platform_accounts',
        'creator_sync_jobs',
        'creator_sync_logs',
        'creators',
        'metric_snapshots',
        'migration_runs',
        'platform_connections',
        'platform_integrations',
        'posts',
        'tags',
        'workspaces',
      ].sort(),
    )

    const prismaFk = await prisma.$queryRawUnsafe<Array<{ foreign_keys: number }>>('PRAGMA foreign_keys')
    expect(Number(prismaFk[0]?.foreign_keys)).toBe(1)

    expect(await prisma.creatorPlatformAccount.count()).toBe(0)
    expect(await prisma.creatorDiscoveryCandidate.count()).toBe(0)
    expect(await prisma.creatorContent.count()).toBe(0)
    expect(await prisma.creatorContentMetricSnapshot.count()).toBe(0)
    expect(await prisma.creatorAccountMetricSnapshot.count()).toBe(0)
    expect(await prisma.platformIntegration.count()).toBe(0)
    expect(await prisma.platformConnection.count()).toBe(0)
    expect(await prisma.creatorSyncJob.count()).toBe(0)
    expect(await prisma.creatorSyncLog.count()).toBe(0)
  })

  it('supports workspace bootstrap and post CRUD', async () => {
    const repos = createPrismaRepositories(getPrisma())
    const boot = await bootstrapLocalWorkspace(repos)
    const created = await repos.posts.create({
      workspaceId: boot.workspace.id,
      brandId: boot.brand.id,
      title: 'SQLite post',
      platform: 'instagram',
      contentType: 'reel',
      status: 'planned',
      hashtags: [],
      assetIds: [],
      assetLinks: [],
    })
    const listed = await repos.posts.list({ workspaceId: boot.workspace.id })
    expect(listed.total).toBe(1)
    const updated = await repos.posts.update(created.id, { title: 'Updated SQLite post' })
    expect(updated.title).toBe('Updated SQLite post')
    await repos.posts.softDelete([created.id])
    expect((await repos.posts.list({ workspaceId: boot.workspace.id })).total).toBe(0)
    await repos.posts.restore([created.id])
    expect((await repos.posts.getById(created.id))?.deletedAt).toBeUndefined()
  })

  it('enforces foreign keys for posts and snapshots', async () => {
    const prisma = getPrisma()
    await expect(
      prisma.post.create({
        data: {
          id: createId(),
          workspaceId: 'missing-ws',
          brandId: 'missing-brand',
          title: 'orphan',
          platform: 'youtube',
          contentType: 'reel',
          status: 'draft',
          hashtags: [],
          assetIds: [],
          assetLinks: [],
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      }),
    ).rejects.toThrow()
  })

  it('keeps workspace data isolated by workspaceId filters', async () => {
    const prisma = getPrisma()
    const repos = createPrismaRepositories(prisma)
    const now = nowIso()
    await repos.workspaces.upsert({
      id: 'ws-a',
      name: 'A',
      timezone: 'UTC',
      weekStartDay: 1,
      createdAt: now,
      updatedAt: now,
    })
    await repos.workspaces.upsert({
      id: 'ws-b',
      name: 'B',
      timezone: 'UTC',
      weekStartDay: 1,
      createdAt: now,
      updatedAt: now,
    })
    await repos.brands.upsert({
      id: 'brand-a',
      workspaceId: 'ws-a',
      name: 'Brand A',
      createdAt: now,
      updatedAt: now,
    })
    await repos.brands.upsert({
      id: 'brand-b',
      workspaceId: 'ws-b',
      name: 'Brand B',
      createdAt: now,
      updatedAt: now,
    })
    await repos.posts.create({
      workspaceId: 'ws-a',
      brandId: 'brand-a',
      title: 'Only A',
      platform: 'tiktok',
      contentType: 'short_video',
      status: 'draft',
      hashtags: [],
      assetIds: [],
      assetLinks: [],
    })
    await repos.posts.create({
      workspaceId: 'ws-b',
      brandId: 'brand-b',
      title: 'Only B',
      platform: 'tiktok',
      contentType: 'short_video',
      status: 'draft',
      hashtags: [],
      assetIds: [],
      assetLinks: [],
    })
    const onlyA = await repos.posts.list({ workspaceId: 'ws-a' })
    expect(onlyA.items.map((item) => item.title)).toEqual(['Only A'])
  })

  it('stores independent status and URL for each platform row', async () => {
    const repos = createPrismaRepositories(getPrisma())
    const boot = await bootstrapLocalWorkspace(repos)
    const groupId = createId()
    await repos.posts.create({
      workspaceId: boot.workspace.id,
      brandId: boot.brand.id,
      contentGroupId: groupId,
      title: 'Cross platform',
      platform: 'instagram',
      contentType: 'reel',
      status: 'published',
      postUrl: 'https://example.com/ig',
      hashtags: [],
      assetIds: [],
      assetLinks: [],
    })
    await repos.posts.create({
      workspaceId: boot.workspace.id,
      brandId: boot.brand.id,
      contentGroupId: groupId,
      title: 'Cross platform',
      platform: 'youtube',
      contentType: 'reel',
      status: 'planned',
      postUrl: 'https://example.com/yt',
      hashtags: [],
      assetIds: [],
      assetLinks: [],
    })
    const rows = await repos.posts.list({ workspaceId: boot.workspace.id, pageSize: 20 })
    const instagram = rows.items.find((item) => item.platform === 'instagram')
    const youtube = rows.items.find((item) => item.platform === 'youtube')
    expect(instagram?.status).toBe('published')
    expect(instagram?.postUrl).toBe('https://example.com/ig')
    expect(youtube?.status).toBe('planned')
    expect(youtube?.postUrl).toBe('https://example.com/yt')
  })

  it('serves health, platforms, and post APIs', async () => {
    const app = await buildServer()
    const health = await app.inject({ method: 'GET', url: '/api/health' })
    expect(health.statusCode).toBe(200)
    expect(health.json()).toMatchObject({ ok: true, data: { storage: 'sqlite' } })

    const platforms = await app.inject({ method: 'GET', url: '/api/platforms' })
    expect(platforms.json().data).toContain('instagram')

    const boot = await app.inject({ method: 'POST', url: '/api/bootstrap' })
    const workspaceId = boot.json().data.workspace.id as string
    const brandId = boot.json().data.brand.id as string
    const created = await app.inject({
      method: 'POST',
      url: '/api/posts',
      payload: {
        workspaceId,
        brandId,
        title: 'API post',
        platform: 'facebook',
        contentType: 'image',
        status: 'draft',
        hashtags: [],
        assetIds: [],
        assetLinks: [],
      },
    })
    expect(created.statusCode).toBe(200)
    const listed = await app.inject({
      method: 'GET',
      url: `/api/posts?workspaceId=${workspaceId}&brandId=${brandId}`,
    })
    expect(listed.json().data.total).toBe(1)
    await app.close()
  })

  it('migrates a backup, verifies counts, and stays idempotent', async () => {
    const repos = createPrismaRepositories(getPrisma())
    const boot = await bootstrapLocalWorkspace(repos)
    await repos.posts.create({
      workspaceId: boot.workspace.id,
      brandId: boot.brand.id,
      title: 'Migrated post',
      platform: 'instagram',
      contentType: 'reel',
      status: 'published',
      publishedAt: nowIso(),
      hashtags: ['demo'],
      assetIds: [],
      assetLinks: [],
    })
    const backup = await buildWorkspaceBackup(repos)
    await resetSqlite()

    const first = await migrateBackupToSqlite(getPrisma(), backup)
    expect(first.idempotent).toBe(false)
    expect(first.counts.posts).toBe(1)
    const second = await migrateBackupToSqlite(getPrisma(), backup)
    expect(second.idempotent).toBe(true)
    expect((await repos.posts.list({ workspaceId: boot.workspace.id })).total).toBe(1)
  })

  it('rolls SQLite back when migration fails after write', async () => {
    const repos = createPrismaRepositories(getPrisma())
    await bootstrapLocalWorkspace(repos)
    const backup = await buildWorkspaceBackup(repos)
    await resetSqlite()

    await expect(
      migrateBackupToSqlite(getPrisma(), backup, { failAfterWrite: true }),
    ).rejects.toThrow(/Forced migration failure|rolled back/)

    const prisma = getPrisma()
    expect(await prisma.workspace.count()).toBe(0)
    expect(await prisma.post.count()).toBe(0)
    const failed = await prisma.migrationRun.findFirst()
    expect(failed?.status).toBe('failed')
  })

  it('keeps existing creator listing and health after the intelligence schema lands', async () => {
    const app = await buildServer()
    const boot = await app.inject({ method: 'POST', url: '/api/bootstrap' })
    const brandId = boot.json().data.brand.id as string
    const created = await app.inject({
      method: 'PUT',
      url: '/api/creators/creator-intel-keep',
      payload: {
        id: 'creator-intel-keep',
        workspaceId: boot.json().data.workspace.id,
        brandId,
        name: 'Directory creator',
        createdAt: nowIso(),
        updatedAt: nowIso(),
      },
    })
    expect(created.statusCode).toBe(200)
    const listed = await app.inject({ method: 'GET', url: `/api/creators?brandId=${brandId}` })
    expect(listed.statusCode).toBe(200)
    expect(listed.json().data.map((item: { name: string }) => item.name)).toContain('Directory creator')
    const health = await app.inject({ method: 'GET', url: '/api/health' })
    expect(health.json()).toMatchObject({ ok: true, data: { storage: 'sqlite' } })
    await app.close()
  })

  it('enforces composite brand isolation and candidate partial uniqueness', async () => {
    const prisma = getPrisma()
    const repos = createPrismaRepositories(prisma)
    const now = nowIso()
    await repos.workspaces.upsert({
      id: 'ws-intel',
      name: 'Intel',
      timezone: 'UTC',
      weekStartDay: 1,
      createdAt: now,
      updatedAt: now,
    })
    await repos.brands.upsert({
      id: 'brand-intel-a',
      workspaceId: 'ws-intel',
      name: 'A',
      createdAt: now,
      updatedAt: now,
    })
    await repos.brands.upsert({
      id: 'brand-intel-b',
      workspaceId: 'ws-intel',
      name: 'B',
      createdAt: now,
      updatedAt: now,
    })
    await repos.creators.upsert({
      id: 'creator-intel-a',
      workspaceId: 'ws-intel',
      brandId: 'brand-intel-a',
      name: 'Creator A',
      createdAt: now,
      updatedAt: now,
    })

    await expect(
      prisma.creatorPlatformAccount.create({
        data: {
          id: 'acct-mismatch',
          workspaceId: 'ws-intel',
          brandId: 'brand-intel-b',
          creatorId: 'creator-intel-a',
          platform: 'youtube',
          platformUserId: 'UC123',
          resourceType: 'youtube_channel',
          status: 'unlinked',
          discoverySource: 'manual_url',
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      }),
    ).rejects.toThrow()

    await prisma.creatorPlatformAccount.create({
      data: {
        id: 'acct-ok',
        workspaceId: 'ws-intel',
        brandId: 'brand-intel-a',
        creatorId: 'creator-intel-a',
        platform: 'youtube',
        platformUserId: 'UC123',
        resourceType: 'youtube_channel',
        status: 'unlinked',
        discoverySource: 'manual_url',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    })

    await prisma.creatorDiscoveryCandidate.create({
      data: {
        id: 'cand-1',
        workspaceId: 'ws-intel',
        brandId: 'brand-intel-a',
        platform: 'youtube',
        platformUserId: 'UC999',
        dedupeKey: 'uid:UC999',
        source: 'manual_url',
        status: 'pending',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    })
    await expect(
      prisma.creatorDiscoveryCandidate.create({
        data: {
          id: 'cand-2',
          workspaceId: 'ws-intel',
          brandId: 'brand-intel-a',
          platform: 'youtube',
          platformUserId: 'UC999',
          dedupeKey: 'url:https://youtube.com/@other',
          source: 'manual_url',
          status: 'pending',
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      }),
    ).rejects.toThrow()
  })

  it('keeps nullable content metrics null and restores v2 backup after intel rows exist', async () => {
    const prisma = getPrisma()
    const repos = createPrismaRepositories(prisma)
    const boot = await bootstrapLocalWorkspace(repos)
    const now = new Date()
    await prisma.creator.create({
      data: {
        id: 'creator-restore',
        workspaceId: boot.workspace.id,
        brandId: boot.brand.id,
        name: 'Restore creator',
        createdAt: now,
        updatedAt: now,
      },
    })
    await prisma.creatorPlatformAccount.create({
      data: {
        id: 'acct-restore',
        workspaceId: boot.workspace.id,
        brandId: boot.brand.id,
        creatorId: 'creator-restore',
        platform: 'tiktok',
        platformUserId: 'tt-1',
        resourceType: 'tiktok_user',
        status: 'unlinked',
        discoverySource: 'manual_url',
        createdAt: now,
        updatedAt: now,
      },
    })
    await prisma.creatorContent.create({
      data: {
        id: 'content-restore',
        workspaceId: boot.workspace.id,
        brandId: boot.brand.id,
        creatorId: 'creator-restore',
        platformAccountId: 'acct-restore',
        platform: 'tiktok',
        platformContentId: 'vid-1',
        createdAt: now,
        updatedAt: now,
      },
    })
    await prisma.creatorContentMetricSnapshot.create({
      data: {
        id: 'snap-restore',
        workspaceId: boot.workspace.id,
        brandId: boot.brand.id,
        contentId: 'content-restore',
        capturedAt: now,
        captureBucket: '2026-12-23T03',
        source: 'public',
        views: null,
        likes: 12n,
        createdAt: now,
      },
    })
    const snapshot = await prisma.creatorContentMetricSnapshot.findUnique({ where: { id: 'snap-restore' } })
    expect(snapshot?.views).toBeNull()
    expect(snapshot?.likes).toBe(12n)

    const backup = await buildWorkspaceBackup(repos)
    await repos.backup.restoreBackup(backup)
    expect(await prisma.creatorPlatformAccount.count()).toBe(0)
    expect(await prisma.creatorContentMetricSnapshot.count()).toBe(0)
    expect((await repos.creators.listByBrand(boot.brand.id)).map((item) => item.name)).toContain(
      'Restore creator',
    )
  })

  it('clears intelligence rows on confirmed v2 restore and leaves no orphan accounts', async () => {
    const prisma = getPrisma()
    const repos = createPrismaRepositories(prisma)
    const boot = await bootstrapLocalWorkspace(repos)
    const now = new Date()
    await prisma.creator.create({
      data: {
        id: 'creator-orphan-guard',
        workspaceId: boot.workspace.id,
        brandId: boot.brand.id,
        name: 'Guard creator',
        createdAt: now,
        updatedAt: now,
      },
    })
    await prisma.creatorPlatformAccount.create({
      data: {
        id: 'acct-orphan-guard',
        workspaceId: boot.workspace.id,
        brandId: boot.brand.id,
        creatorId: 'creator-orphan-guard',
        platform: 'youtube',
        platformUserId: 'UC-guard',
        resourceType: 'youtube_channel',
        status: 'unlinked',
        discoverySource: 'manual_url',
        createdAt: now,
        updatedAt: now,
      },
    })

    const backup = await buildWorkspaceBackup(repos)
    await restoreWorkspaceBackup(repos, backup, true)
    expect(await prisma.creatorPlatformAccount.count()).toBe(0)
    const orphans = await prisma.$queryRawUnsafe<Array<{ count: number }>>(
      `SELECT COUNT(*) as count FROM creator_platform_accounts a
       LEFT JOIN creators c ON c.id = a.creatorId
       WHERE c.id IS NULL`,
    )
    expect(Number(orphans[0]?.count)).toBe(0)
    expect((await repos.creators.listByBrand(boot.brand.id)).map((item) => item.name)).toContain(
      'Guard creator',
    )

    const exported = await repos.backup.exportBackup()
    expect(exported.posts).toEqual(expect.any(Array))
    expect(exported).not.toHaveProperty('creatorPlatformAccounts')
  })

  it('restores intelligence rows when a confirmed v2 restore fails verification', async () => {
    const prisma = getPrisma()
    const repos = createPrismaRepositories(prisma)
    const boot = await bootstrapLocalWorkspace(repos)
    await repos.posts.create({
      workspaceId: boot.workspace.id,
      brandId: boot.brand.id,
      title: 'Keep post',
      platform: 'instagram',
      contentType: 'reel',
      status: 'draft',
      hashtags: [],
      assetIds: [],
      assetLinks: [],
    })
    const now = new Date()
    await prisma.creator.create({
      data: {
        id: 'creator-rollback',
        workspaceId: boot.workspace.id,
        brandId: boot.brand.id,
        name: 'Rollback creator',
        createdAt: now,
        updatedAt: now,
      },
    })
    await prisma.creatorPlatformAccount.create({
      data: {
        id: 'acct-rollback',
        workspaceId: boot.workspace.id,
        brandId: boot.brand.id,
        creatorId: 'creator-rollback',
        platform: 'tiktok',
        platformUserId: 'tt-rollback',
        resourceType: 'tiktok_user',
        status: 'unlinked',
        discoverySource: 'manual_url',
        createdAt: now,
        updatedAt: now,
      },
    })

    const backup = await buildWorkspaceBackup(repos)
    let exportCalls = 0
    const originalExport = repos.backup.exportBackup.bind(repos.backup)
    repos.backup.exportBackup = async () => {
      const records = await originalExport()
      exportCalls += 1
      if (exportCalls === 2) return { ...records, posts: [] }
      return records
    }

    await expect(restoreWorkspaceBackup(repos, backup, true)).rejects.toThrow(/counts/i)
    expect(await prisma.post.count()).toBe(1)
    expect(await prisma.creator.count()).toBe(1)
    expect(await prisma.creatorPlatformAccount.count()).toBe(1)
  })
})
