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

const tempDir = mkdtempSync(path.join(tmpdir(), 'pedrocchi-intel-analytics-'))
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

describe('Creator intelligence analytics', () => {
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

  it('reads only intel snapshots, keeps missing metrics null, and leaves existing analytics unchanged', async () => {
    const prisma = getPrisma()
    const repos = createPrismaRepositories(prisma)
    const boot = await bootstrapLocalWorkspace(repos)
    const app = await buildServer()
    const now = new Date('2026-12-23T02:00:00.000Z')
    const creatorId = createId()
    const accountId = createId()
    const contentKnownId = createId()
    const contentMissingId = createId()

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
    await prisma.creatorPlatformAccount.create({
      data: {
        id: accountId,
        workspaceId: boot.workspace.id,
        brandId: boot.brand.id,
        creatorId,
        platform: 'youtube',
        platformUserId: 'UC-intel',
        resourceType: 'youtube_channel',
        status: 'linked',
        discoverySource: 'url_import',
        createdAt: now,
        updatedAt: now,
      },
    })
    await prisma.creatorContent.createMany({
      data: [
        {
          id: contentKnownId,
          workspaceId: boot.workspace.id,
          brandId: boot.brand.id,
          creatorId,
          platformAccountId: accountId,
          platform: 'youtube',
          platformContentId: 'vid-known',
          title: 'Known views',
          publishedAt: now,
          createdAt: now,
          updatedAt: now,
        },
        {
          id: contentMissingId,
          workspaceId: boot.workspace.id,
          brandId: boot.brand.id,
          creatorId,
          platformAccountId: accountId,
          platform: 'youtube',
          platformContentId: 'vid-missing',
          title: 'Missing views',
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
          contentId: contentKnownId,
          capturedAt: new Date('2026-12-23T01:00:00.000Z'),
          captureBucket: '2026-12-23T01',
          source: 'authorized_api',
          views: 10n,
          likes: 1n,
          createdAt: now,
        },
        {
          id: createId(),
          workspaceId: boot.workspace.id,
          brandId: boot.brand.id,
          contentId: contentKnownId,
          capturedAt: now,
          captureBucket: '2026-12-23T02',
          source: 'authorized_api',
          views: null,
          likes: 3n,
          createdAt: now,
        },
        {
          id: createId(),
          workspaceId: boot.workspace.id,
          brandId: boot.brand.id,
          contentId: contentMissingId,
          capturedAt: now,
          captureBucket: '2026-12-23T02',
          source: 'authorized_api',
          views: null,
          likes: null,
          createdAt: now,
        },
      ],
    })
    await prisma.creatorAccountMetricSnapshot.create({
      data: {
        id: createId(),
        workspaceId: boot.workspace.id,
        brandId: boot.brand.id,
        platformAccountId: accountId,
        capturedAt: now,
        captureBucket: '2026-12-23T02',
        source: 'authorized_api',
        followerCount: 120n,
        createdAt: now,
      },
    })

    const metricCountBefore = await prisma.metricSnapshot.count()
    const analyticsBefore = await app.inject({
      method: 'GET',
      url: `/api/analytics?brandId=${boot.brand.id}`,
    })

    const intel = await app.inject({
      method: 'GET',
      url: `/api/creator-intel/analytics?brandId=${boot.brand.id}`,
    })
    expect(intel.statusCode).toBe(200)
    const payload = intel.json().data as {
      contentCount: number
      totals: { views: string | null; likes: string | null; reach: string | null }
      topContents: Array<{ id: string; views: string | null; likes: string | null }>
      followerCount: string | null
    }
    expect(payload.contentCount).toBe(2)
    expect(payload.totals.views).toBe('10')
    expect(payload.totals.likes).toBe('3')
    expect(payload.totals.reach).toBeNull()
    expect(payload.followerCount).toBe('120')
    expect(payload.topContents[0]?.id).toBe(contentKnownId)
    expect(payload.topContents[0]?.views).toBe('10')
    expect(payload.topContents[1]?.views).toBeNull()

    const history = await app.inject({
      method: 'GET',
      url: `/api/creator-contents/${contentKnownId}/metrics?brandId=${boot.brand.id}`,
    })
    expect(history.statusCode).toBe(200)
    expect(history.json().data[0].views).toBeNull()
    expect(history.json().data[1].views).toBe('10')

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
