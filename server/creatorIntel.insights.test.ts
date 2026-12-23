import { execSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { bootstrapLocalWorkspace } from '../src/application/workspace/bootstrapLocalWorkspace.ts'
import { createId } from '../src/domain/ids.ts'
import { buildServer } from './app.ts'
import { deleteCreatorIntelRecords } from './intelTables.ts'
import { disconnectPrisma, enableSqliteForeignKeys, getPrisma } from './prisma.ts'
import { createPrismaRepositories } from './repositories.ts'

const tempDir = mkdtempSync(path.join(tmpdir(), 'pedrocchi-intel-insights-'))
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

describe('Creator intelligence insights', () => {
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

  it('uses only authorized collected snapshots and leaves existing analytics unchanged', async () => {
    const prisma = getPrisma()
    const repos = createPrismaRepositories(prisma)
    const boot = await bootstrapLocalWorkspace(repos)
    const app = await buildServer()
    const now = new Date('2026-12-23T02:00:00.000Z')
    const creatorId = createId()
    const connectionId = createId()
    const authorizedAccountId = createId()
    const unauthorizedAccountId = createId()
    const authorizedContentId = createId()
    const unauthorizedContentId = createId()

    await prisma.creator.create({
      data: {
        id: creatorId,
        workspaceId: boot.workspace.id,
        brandId: boot.brand.id,
        name: 'Intel Analyst',
        createdAt: now,
        updatedAt: now,
      },
    })
    await prisma.platformConnection.create({
      data: {
        id: connectionId,
        workspaceId: boot.workspace.id,
        brandId: boot.brand.id,
        provider: 'google',
        externalSubjectId: 'google-user',
        status: 'active',
        createdAt: now,
        updatedAt: now,
      },
    })
    await prisma.creatorPlatformAccount.createMany({
      data: [
        {
          id: authorizedAccountId,
          workspaceId: boot.workspace.id,
          brandId: boot.brand.id,
          creatorId,
          platform: 'youtube',
          platformUserId: 'UC-auth',
          resourceType: 'youtube_channel',
          status: 'linked',
          discoverySource: 'oauth',
          connectionId,
          createdAt: now,
          updatedAt: now,
        },
        {
          id: unauthorizedAccountId,
          workspaceId: boot.workspace.id,
          brandId: boot.brand.id,
          creatorId,
          platform: 'youtube',
          platformUserId: 'UC-public',
          resourceType: 'youtube_channel',
          status: 'linked',
          discoverySource: 'url_import',
          createdAt: now,
          updatedAt: now,
        },
      ],
    })
    await prisma.creatorContent.createMany({
      data: [
        {
          id: authorizedContentId,
          workspaceId: boot.workspace.id,
          brandId: boot.brand.id,
          creatorId,
          platformAccountId: authorizedAccountId,
          platform: 'youtube',
          platformContentId: 'vid-auth',
          title: 'Authorized views',
          publishedAt: now,
          createdAt: now,
          updatedAt: now,
        },
        {
          id: unauthorizedContentId,
          workspaceId: boot.workspace.id,
          brandId: boot.brand.id,
          creatorId,
          platformAccountId: unauthorizedAccountId,
          platform: 'youtube',
          platformContentId: 'vid-public',
          title: 'Unauthorized views',
          publishedAt: now,
          createdAt: now,
          updatedAt: now,
        },
      ],
    })
    await prisma.creatorContentMetricSnapshot.createMany({
      data: [
        {
          id: createId(),
          workspaceId: boot.workspace.id,
          brandId: boot.brand.id,
          contentId: authorizedContentId,
          capturedAt: now,
          captureBucket: '2026-12-23T02',
          source: 'authorized_api',
          views: 10n,
          likes: 3n,
          createdAt: now,
        },
        {
          id: createId(),
          workspaceId: boot.workspace.id,
          brandId: boot.brand.id,
          contentId: unauthorizedContentId,
          capturedAt: now,
          captureBucket: '2026-12-23T02',
          source: 'authorized_api',
          views: 999n,
          likes: 90n,
          createdAt: now,
        },
      ],
    })

    const metricCountBefore = await prisma.metricSnapshot.count()
    const analyticsBefore = await app.inject({
      method: 'GET',
      url: `/api/analytics?brandId=${boot.brand.id}`,
    })

    const insights = await app.inject({
      method: 'GET',
      url: `/api/creator-intel/insights?brandId=${boot.brand.id}`,
    })
    expect(insights.statusCode).toBe(200)
    const payload = insights.json().data as {
      contentCount: number
      authorizedAccountCount: number
      insights: Array<{ code: string; params: Record<string, string>; source: string; capturedAt: string | null }>
    }
    expect(payload.authorizedAccountCount).toBe(1)
    expect(payload.contentCount).toBe(1)
    expect(payload.insights.some((item) => item.params.title === 'Unauthorized views')).toBe(false)
    expect(payload.insights.some((item) => item.params.views === '999')).toBe(false)
    const top = payload.insights.find((item) => item.code === 'top_content')
    expect(top?.params.views).toBe('10')
    expect(top?.source).toBe('authorized_api')
    expect(top?.capturedAt).toBe(now.toISOString())

    const analyticsAfter = await app.inject({
      method: 'GET',
      url: `/api/analytics?brandId=${boot.brand.id}`,
    })
    expect(analyticsAfter.json()).toEqual(analyticsBefore.json())
    expect(await prisma.metricSnapshot.count()).toBe(metricCountBefore)
    expect(await prisma.post.count()).toBe(0)

    await app.close()
  })
})
