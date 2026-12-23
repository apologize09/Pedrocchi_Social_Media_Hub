import { execSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { bootstrapLocalWorkspace } from '../src/application/workspace/bootstrapLocalWorkspace.ts'
import { buildServer } from './app.ts'
import { deleteCreatorIntelRecords } from './intelTables.ts'
import { disconnectPrisma, enableSqliteForeignKeys, getPrisma } from './prisma.ts'
import { createPrismaRepositories } from './repositories.ts'

const tempDir = mkdtempSync(path.join(tmpdir(), 'pedrocchi-intel-search-'))
const dbFile = path.join(tempDir, 'test.db')
const originalYoutubeKey = process.env.YOUTUBE_API_KEY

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

describe('Creator discovery search', () => {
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
    delete process.env.YOUTUBE_API_KEY
    await resetSqlite()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  afterAll(async () => {
    if (originalYoutubeKey === undefined) delete process.env.YOUTUBE_API_KEY
    else process.env.YOUTUBE_API_KEY = originalYoutubeKey
    await disconnectPrisma()
    rmSync(tempDir, { recursive: true, force: true })
  })

  it('returns unavailable without a YouTube key and writes no candidates', async () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    const repos = createPrismaRepositories(getPrisma())
    const boot = await bootstrapLocalWorkspace(repos)
    const app = await buildServer()

    const response = await app.inject({
      method: 'POST',
      url: '/api/creator-discovery/search',
      payload: { brandId: boot.brand.id, platform: 'youtube', query: 'acme' },
    })
    expect(response.statusCode).toBe(503)
    expect(response.json().error.code).toBe('UNAVAILABLE')
    expect(await getPrisma().creatorDiscoveryCandidate.count()).toBe(0)
    expect(await getPrisma().creatorDiscoveryCandidate.count({ where: { source: 'youtube_search' } })).toBe(
      0,
    )
    expect(fetchSpy).not.toHaveBeenCalled()
    await app.close()
  })

  it('keeps Instagram, Facebook, and TikTok search unavailable', async () => {
    process.env.YOUTUBE_API_KEY = 'test-youtube-key-value'
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    const repos = createPrismaRepositories(getPrisma())
    const boot = await bootstrapLocalWorkspace(repos)
    const app = await buildServer()

    for (const platform of ['instagram', 'facebook', 'tiktok'] as const) {
      const response = await app.inject({
        method: 'POST',
        url: '/api/creator-discovery/search',
        payload: { brandId: boot.brand.id, platform, query: 'acme' },
      })
      expect(response.statusCode).toBe(503)
      expect(response.json().error.code).toBe('UNAVAILABLE')
    }
    expect(await getPrisma().creatorDiscoveryCandidate.count()).toBe(0)
    expect(fetchSpy).not.toHaveBeenCalled()
    await app.close()
  })

  it('persists YouTube search candidates when a key is configured and fetch is mocked', async () => {
    process.env.YOUTUBE_API_KEY = 'test-youtube-key-value'
    const fetchSpy = vi.fn(async (input: URL | string) => {
      const url = new URL(String(input))
      expect(url.hostname).toBe('www.googleapis.com')
      return new Response(
        JSON.stringify({
          nextPageToken: 'next-token',
          items: [
            {
              id: { channelId: 'UCabcdefghijklmnopqrstuv' },
              snippet: { title: 'Acme Coffee', customUrl: '@acmecoffee' },
            },
          ],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      )
    })
    vi.stubGlobal('fetch', fetchSpy)

    const prisma = getPrisma()
    const repos = createPrismaRepositories(prisma)
    const boot = await bootstrapLocalWorkspace(repos)
    const app = await buildServer()

    const first = await app.inject({
      method: 'POST',
      url: '/api/creator-discovery/search',
      payload: { brandId: boot.brand.id, platform: 'youtube', query: 'acme', pageSize: 5 },
    })
    expect(first.statusCode).toBe(200)
    expect(first.json().data.items).toHaveLength(1)
    expect(first.json().data.items[0].source).toBe('youtube_search')
    expect(first.json().data.items[0].status).toBe('pending')
    expect(first.json().data.nextCursor).toBe('next-token')
    expect(JSON.stringify(first.json())).not.toContain('test-youtube-key-value')

    const second = await app.inject({
      method: 'POST',
      url: '/api/creator-discovery/search',
      payload: {
        brandId: boot.brand.id,
        platform: 'youtube',
        query: 'acme',
        cursor: 'next-token',
        pageSize: 5,
      },
    })
    expect(second.statusCode).toBe(200)
    expect(await prisma.creatorDiscoveryCandidate.count()).toBe(1)
    expect(await prisma.post.count()).toBe(0)
    expect(fetchSpy).toHaveBeenCalledTimes(2)
    await app.close()
  })
})
