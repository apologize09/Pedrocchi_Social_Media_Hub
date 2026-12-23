import { execSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { bootstrapLocalWorkspace } from '../src/application/workspace/bootstrapLocalWorkspace.ts'
import { createId, nowIso } from '../src/domain/ids.ts'
import { buildWorkspaceBackup } from '../src/application/backup/workspaceBackup.ts'
import { buildServer } from './app.ts'
import { migrateBackupToSqlite } from './migration.ts'
import { disconnectPrisma, enableSqliteForeignKeys, getPrisma } from './prisma.ts'
import { createPrismaRepositories } from './repositories.ts'

const tempDir = mkdtempSync(path.join(tmpdir(), 'pedrocchi-sqlite-'))
const dbFile = path.join(tempDir, 'test.db')

async function resetSqlite() {
  const prisma = getPrisma()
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
        'creators',
        'metric_snapshots',
        'migration_runs',
        'posts',
        'tags',
        'workspaces',
      ].sort(),
    )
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
})
