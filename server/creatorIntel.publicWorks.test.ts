import { execSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { bootstrapLocalWorkspace } from '../src/application/workspace/bootstrapLocalWorkspace.ts'
import { createId } from '../src/domain/ids.ts'
import { buildServer } from './app.ts'
import { deleteCreatorIntelRecords } from './intelTables.ts'
import { disconnectPrisma, enableSqliteForeignKeys, getPrisma } from './prisma.ts'
import { createPrismaRepositories } from './repositories.ts'
import { createSyncJobRunner } from './sync/jobRunner.ts'

const tempDir = mkdtempSync(path.join(tmpdir(), 'pedrocchi-intel-public-works-'))
const dbFile = path.join(tempDir, 'test.db')

const youtubeVideosHtml = `
  <html><head><title>Pedrocchi Channel - YouTube</title></head>
  <body>
    <script>
      var ytInitialData = {"contents":{"lockupViewModel":{"contentId":"abc123video","contentType":"LOCKUP_CONTENT_TYPE_VIDEO","metadata":{"lockupMetadataViewModel":{"title":{"content":"Cafe morning"},"metadata":{"contentMetadataViewModel":{"metadataRows":[{"metadataParts":[{"text":{"content":"2.4K"},"accessibilityLabel":"2.4 thousand views"},{"text":{"content":"3d ago"},"accessibilityLabel":"3 days ago"}]}]}}}},"contentImage":{"thumbnailViewModel":{"image":{"sources":[{"url":"https://i.ytimg.com/vi/abc123video/hqdefault.jpg"}]}}}}}}};
    </script>
  </body></html>
`

const youtubeShortsHtml = `
  <html><head><title>Pedrocchi Channel - YouTube</title></head>
  <body>
    <script>
      var ytInitialData = {"contents":{"shortsLockupViewModel":{"entityId":"shorts-shelf-item-short987","accessibilityText":"Cafe short, 18 views - play Short","onTap":{"innertubeCommand":{"reelWatchEndpoint":{"videoId":"short987"}}},"overlayMetadata":{"primaryText":{"content":"Cafe short"},"secondRow":{"metadataParts":[{"text":{"content":"18 views"}}]}}}}};
    </script>
  </body></html>
`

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

describe('Creator intelligence public works sync', () => {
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
    vi.unstubAllGlobals()
    await disconnectPrisma()
    rmSync(tempDir, { recursive: true, force: true })
  })

  it('collects public works without authorization and keeps them when a later login wall appears', async () => {
    const fetchMock = vi.fn(async (input: unknown) => {
      const url = String(input)
      return new Response(url.includes('/shorts') ? youtubeShortsHtml : youtubeVideosHtml, {
        status: 200,
        headers: { 'content-type': 'text/html' },
      })
    })
    vi.stubGlobal('fetch', fetchMock)

    const prisma = getPrisma()
    const repos = createPrismaRepositories(prisma)
    const boot = await bootstrapLocalWorkspace(repos)
    const now = new Date()
    const creator = await prisma.creator.create({
      data: {
        id: createId(),
        workspaceId: boot.workspace.id,
        brandId: boot.brand.id,
        name: 'Public Works Creator',
        createdAt: now,
        updatedAt: now,
      },
    })
    const account = await prisma.creatorPlatformAccount.create({
      data: {
        id: createId(),
        workspaceId: boot.workspace.id,
        brandId: boot.brand.id,
        creatorId: creator.id,
        platform: 'youtube',
        platformUserId: 'pedrocchi',
        handle: 'pedrocchi',
        profileUrl: 'https://www.youtube.com/@pedrocchi',
        resourceType: 'youtube_channel',
        status: 'unlinked',
        discoverySource: 'manual_url',
        createdAt: now,
        updatedAt: now,
      },
    })
    const postsBefore = await prisma.post.count()
    const app = await buildServer()
    const queued = await app.inject({
      method: 'POST',
      url: '/api/creator-sync/jobs',
      payload: { brandId: boot.brand.id, platformAccountId: account.id },
    })
    expect(queued.json().data.status).toBe('queued')

    const runner = createSyncJobRunner(prisma, 'public-works-worker')
    await runner.runOnce()

    const contents = await app.inject({
      method: 'GET',
      url: `/api/creators/${creator.id}/contents?brandId=${boot.brand.id}`,
    })
    expect(contents.json().data).toHaveLength(2)
    expect(contents.json().data.map((row: { title: string }) => row.title).sort()).toEqual([
      'Cafe morning',
      'Cafe short',
    ])
    expect(
      contents.json().data.find((row: { title: string }) => row.title === 'Cafe morning')?.permalink,
    ).toBe('https://www.youtube.com/watch?v=abc123video')
    expect(
      contents.json().data.find((row: { title: string }) => row.title === 'Cafe short')?.permalink,
    ).toBe('https://www.youtube.com/shorts/short987')
    expect(
      contents.json().data.find((row: { title: string }) => row.title === 'Cafe morning')?.views,
    ).toBe('2400')
    expect(contents.json().data.find((row: { title: string }) => row.title === 'Cafe short')?.views).toBe(
      '18',
    )
    expect(await prisma.post.count()).toBe(postsBefore)
    expect(fetchMock.mock.calls.some((call) => String(call.at(0)).includes('/videos'))).toBe(true)
    expect(fetchMock.mock.calls.some((call) => String(call.at(0)).includes('/shorts'))).toBe(true)

    fetchMock.mockImplementation(async () => {
      return new Response('<title>Login</title>', {
        status: 200,
        headers: { 'content-type': 'text/html' },
      })
    })
    const again = await app.inject({
      method: 'POST',
      url: '/api/creator-sync/jobs',
      payload: { brandId: boot.brand.id, platformAccountId: account.id },
    })
    expect(again.json().data.status).toBe('queued')
    await runner.runOnce()
    const kept = await prisma.creatorContent.count()
    expect(kept).toBe(2)
    const failed = await prisma.creatorSyncJob.findUnique({ where: { id: again.json().data.id } })
    expect(failed?.status).toBe('failed')
    expect(failed?.errorCode).toBe('LOGIN_REQUIRED')

    await app.close()
    vi.unstubAllGlobals()
  })
})
