import { execSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { bootstrapLocalWorkspace } from '../src/application/workspace/bootstrapLocalWorkspace.ts'
import { buildServer } from './app.ts'
import { deleteCreatorIntelRecords } from './intelTables.ts'
import { disconnectPrisma, enableSqliteForeignKeys, getPrisma } from './prisma.ts'
import { createPrismaRepositories } from './repositories.ts'

const tempDir = mkdtempSync(path.join(tmpdir(), 'pedrocchi-intel-cap-'))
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

describe('Creator intelligence capabilities', () => {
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

  afterAll(async () => {
    if (originalYoutubeKey === undefined) delete process.env.YOUTUBE_API_KEY
    else process.env.YOUTUBE_API_KEY = originalYoutubeKey
    await disconnectPrisma()
    rmSync(tempDir, { recursive: true, force: true })
  })

  it('returns four platform declarations without secrets and writes no integration rows', async () => {
    const repos = createPrismaRepositories(getPrisma())
    const boot = await bootstrapLocalWorkspace(repos)
    const app = await buildServer()

    const missing = await app.inject({ method: 'GET', url: '/api/creator-intel/capabilities' })
    expect(missing.statusCode).toBe(400)

    const unknown = await app.inject({
      method: 'GET',
      url: '/api/creator-intel/capabilities?brandId=missing-brand',
    })
    expect(unknown.statusCode).toBe(404)

    const response = await app.inject({
      method: 'GET',
      url: `/api/creator-intel/capabilities?brandId=${boot.brand.id}`,
    })
    expect(response.statusCode).toBe(200)
    const payload = response.json() as {
      ok: true
      data: {
        youtubeApiKeyConfigured: boolean
        platforms: Array<{ platform: string; publicAccountDiscovery: boolean }>
      }
    }
    expect(payload.data.youtubeApiKeyConfigured).toBe(false)
    expect(payload.data.platforms.map((item) => item.platform)).toEqual([
      'youtube',
      'instagram',
      'facebook',
      'tiktok',
    ])
    expect(payload.data.platforms.find((item) => item.platform === 'youtube')?.publicAccountDiscovery).toBe(
      false,
    )
    for (const platform of ['instagram', 'facebook', 'tiktok']) {
      expect(
        payload.data.platforms.find((item) => item.platform === platform)?.publicAccountDiscovery,
      ).toBe(false)
    }

    const serialized = JSON.stringify(payload)
    expect(serialized).not.toMatch(/accessToken|refreshToken|clientSecret|cipher|apiKey"\s*:\s*"/i)
    expect(payload).not.toHaveProperty('data.youtubeApiKey')
    expect(await getPrisma().platformIntegration.count()).toBe(0)

    const platforms = await app.inject({ method: 'GET', url: '/api/platforms' })
    expect(platforms.json().data).toContain('youtube')
    const creators = await app.inject({
      method: 'GET',
      url: `/api/creators?brandId=${boot.brand.id}`,
    })
    expect(creators.statusCode).toBe(200)
    await app.close()
  })

  it('reports YouTube discovery as available when a key is configured without echoing it', async () => {
    process.env.YOUTUBE_API_KEY = 'test-youtube-key-value'
    const repos = createPrismaRepositories(getPrisma())
    const boot = await bootstrapLocalWorkspace(repos)
    const app = await buildServer()
    const response = await app.inject({
      method: 'GET',
      url: `/api/creator-intel/capabilities?brandId=${boot.brand.id}`,
    })
    const payload = response.json() as {
      data: {
        youtubeApiKeyConfigured: boolean
        platforms: Array<{ platform: string; publicAccountDiscovery: boolean }>
      }
    }
    expect(payload.data.youtubeApiKeyConfigured).toBe(true)
    expect(payload.data.platforms.find((item) => item.platform === 'youtube')?.publicAccountDiscovery).toBe(
      true,
    )
    expect(JSON.stringify(payload)).not.toContain('test-youtube-key-value')
    await app.close()
  })

  it('rejects creator intelligence requests from non-local origins', async () => {
    const repos = createPrismaRepositories(getPrisma())
    const boot = await bootstrapLocalWorkspace(repos)
    const app = await buildServer()
    const response = await app.inject({
      method: 'GET',
      url: `/api/creator-intel/capabilities?brandId=${boot.brand.id}`,
      headers: { origin: 'https://evil.example' },
    })
    expect(response.statusCode).toBe(403)
    await app.close()
  })
})
