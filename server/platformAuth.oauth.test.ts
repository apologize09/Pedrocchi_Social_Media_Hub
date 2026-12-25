import { execSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { bootstrapLocalWorkspace } from '../src/application/workspace/bootstrapLocalWorkspace.ts'
import { createId } from '../src/domain/ids.ts'
import { buildServer } from './app.ts'
import { encryptSecret } from './crypto/tokenVault.ts'
import { deleteCreatorIntelRecords } from './intelTables.ts'
import { disconnectPrisma, enableSqliteForeignKeys, getPrisma } from './prisma.ts'
import { createPrismaRepositories } from './repositories.ts'
import { createSyncJobRunner } from './sync/jobRunner.ts'

const tempDir = mkdtempSync(path.join(tmpdir(), 'pedrocchi-intel-oauth-'))
const dbFile = path.join(tempDir, 'test.db')
const originalEnv = {
  googleId: process.env.GOOGLE_OAUTH_CLIENT_ID,
  googleSecret: process.env.GOOGLE_OAUTH_CLIENT_SECRET,
  key: process.env.TOKEN_ENCRYPTION_KEY,
  keyId: process.env.TOKEN_ENCRYPTION_KEY_ID,
}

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

describe('Creator intelligence OAuth and authorized sync', () => {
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
    process.env.TOKEN_ENCRYPTION_KEY = Buffer.alloc(32, 9).toString('base64')
    process.env.TOKEN_ENCRYPTION_KEY_ID = 'k-test'
    delete process.env.GOOGLE_OAUTH_CLIENT_ID
    delete process.env.GOOGLE_OAUTH_CLIENT_SECRET
    await resetSqlite()
  })

  afterAll(async () => {
    restore('GOOGLE_OAUTH_CLIENT_ID', originalEnv.googleId)
    restore('GOOGLE_OAUTH_CLIENT_SECRET', originalEnv.googleSecret)
    restore('TOKEN_ENCRYPTION_KEY', originalEnv.key)
    restore('TOKEN_ENCRYPTION_KEY_ID', originalEnv.keyId)
    await disconnectPrisma()
    rmSync(tempDir, { recursive: true, force: true })
  })

  it('returns an authorization URL without tokens and rejects a bad callback state', async () => {
    process.env.GOOGLE_OAUTH_CLIENT_ID = 'google-client'
    process.env.GOOGLE_OAUTH_CLIENT_SECRET = 'google-secret'
    const repos = createPrismaRepositories(getPrisma())
    const boot = await bootstrapLocalWorkspace(repos)
    const app = await buildServer()

    const started = await app.inject({
      method: 'POST',
      url: '/api/platform-authorizations/google/start',
      payload: { brandId: boot.brand.id },
    })
    expect(started.statusCode).toBe(200)
    const payload = started.json() as { data: { authorizationUrl: string } }
    expect(payload.data.authorizationUrl).toContain('accounts.google.com')
    expect(payload.data.authorizationUrl).toContain('code_challenge=')
    expect(JSON.stringify(payload)).not.toMatch(/google-secret|access_token|refresh_token/)

    const bad = await app.inject({
      method: 'GET',
      url: '/api/platform-authorizations/callback?code=abc&state=wrong-state',
    })
    expect(bad.statusCode).toBe(302)
    expect(bad.headers.location).toContain('oauth=error')
    await app.close()
  })

  it('blocks unauthorized sync jobs and writes no contents or posts', async () => {
    const repos = createPrismaRepositories(getPrisma())
    const boot = await bootstrapLocalWorkspace(repos)
    const now = new Date()
    const creator = await getPrisma().creator.create({
      data: {
        id: createId(),
        workspaceId: boot.workspace.id,
        brandId: boot.brand.id,
        name: 'Sync Creator',
        createdAt: now,
        updatedAt: now,
      },
    })
    const account = await getPrisma().creatorPlatformAccount.create({
      data: {
        id: createId(),
        workspaceId: boot.workspace.id,
        brandId: boot.brand.id,
        creatorId: creator.id,
        platform: 'youtube',
        platformUserId: 'UCabcdefghijklmnopqrstuv',
        resourceType: 'youtube_channel',
        status: 'unlinked',
        discoverySource: 'manual_url',
        createdAt: now,
        updatedAt: now,
      },
    })
    const postsBefore = await getPrisma().post.count()
    const app = await buildServer()
    const queued = await app.inject({
      method: 'POST',
      url: '/api/creator-sync/jobs',
      payload: { brandId: boot.brand.id, platformAccountId: account.id },
    })
    expect(queued.statusCode).toBe(200)
    expect(queued.json().data.status).toBe('queued')
    expect(await getPrisma().creatorContent.count()).toBe(0)
    expect(await getPrisma().post.count()).toBe(postsBefore)
    await app.close()
  })

  it('revokes cipher text, blocks later sync, and collects authorized YouTube pages with null gaps', async () => {
    const fetchSpy = vi.fn(async (input: URL | string) => {
      const url = String(input)
      if (url.startsWith('https://oauth2.googleapis.com/revoke')) {
        return new Response('{}', { status: 200 })
      }
      if (url.includes('/youtube/v3/channels')) {
        return json({
          items: [
            {
              id: 'UCabcdefghijklmnopqrstuv',
              snippet: { title: 'Demo Channel', customUrl: '@demo' },
              statistics: { subscriberCount: '12', videoCount: '1', viewCount: '40' },
              contentDetails: { relatedPlaylists: { uploads: 'UUdemo' } },
            },
          ],
        })
      }
      if (url.includes('/youtube/v3/playlistItems')) {
        return json({
          items: [{ contentDetails: { videoId: 'video-1' }, snippet: { resourceId: { videoId: 'video-1' } } }],
        })
      }
      if (url.includes('/youtube/v3/videos')) {
        return json({
          items: [
            {
              id: 'video-1',
              snippet: { title: 'Demo video', publishedAt: '2026-12-01T00:00:00.000Z' },
              statistics: { viewCount: '9', likeCount: '2' },
            },
          ],
        })
      }
      throw new Error(`unexpected fetch ${url}`)
    })
    vi.stubGlobal('fetch', fetchSpy)

    const repos = createPrismaRepositories(getPrisma())
    const boot = await bootstrapLocalWorkspace(repos)
    const now = new Date()
    const creator = await getPrisma().creator.create({
      data: {
        id: createId(),
        workspaceId: boot.workspace.id,
        brandId: boot.brand.id,
        name: 'Auth Creator',
        createdAt: now,
        updatedAt: now,
      },
    })
    const encrypted = encryptSecret('access-token-value')
    const connection = await getPrisma().platformConnection.create({
      data: {
        id: createId(),
        workspaceId: boot.workspace.id,
        brandId: boot.brand.id,
        provider: 'google',
        externalSubjectId: 'google-user-1',
        status: 'active',
        accessTokenCipher: encrypted.cipher,
        tokenKeyId: encrypted.keyId,
        createdAt: now,
        updatedAt: now,
      },
    })
    const account = await getPrisma().creatorPlatformAccount.create({
      data: {
        id: createId(),
        workspaceId: boot.workspace.id,
        brandId: boot.brand.id,
        creatorId: creator.id,
        platform: 'youtube',
        platformUserId: 'UCabcdefghijklmnopqrstuv',
        resourceType: 'youtube_channel',
        status: 'linked',
        discoverySource: 'oauth',
        connectionId: connection.id,
        createdAt: now,
        updatedAt: now,
      },
    })

    const app = await buildServer()
    const listed = await app.inject({
      method: 'GET',
      url: `/api/platform-authorizations?brandId=${boot.brand.id}`,
    })
    expect(JSON.stringify(listed.json())).not.toContain('access-token-value')
    expect(JSON.stringify(listed.json())).not.toContain(encrypted.cipher)

    const queued = await app.inject({
      method: 'POST',
      url: '/api/creator-sync/jobs',
      payload: { brandId: boot.brand.id, platformAccountId: account.id },
    })
    expect(queued.json().data.status).toBe('queued')

    const runner = createSyncJobRunner(getPrisma(), 'test-worker')
    await runner.runOnce()
    expect(await getPrisma().creatorContent.count()).toBe(1)
    const snapshot = await getPrisma().creatorContentMetricSnapshot.findFirst()
    expect(snapshot?.views).toBe(9n)
    expect(snapshot?.impressions).toBeNull()
    expect(snapshot?.reach).toBeNull()
    expect(await getPrisma().post.count()).toBe(0)

    const revoked = await app.inject({
      method: 'POST',
      url: `/api/platform-authorizations/${connection.id}/revoke`,
      payload: { brandId: boot.brand.id },
    })
    expect(revoked.statusCode).toBe(200)
    const stored = await getPrisma().platformConnection.findUnique({ where: { id: connection.id } })
    expect(stored?.accessTokenCipher).toBeNull()
    expect(stored?.status).toBe('revoked')

    const publicQueued = await app.inject({
      method: 'POST',
      url: '/api/creator-sync/jobs',
      payload: { brandId: boot.brand.id, platformAccountId: account.id },
    })
    expect(publicQueued.json().data.status).toBe('queued')

    const cipherRows = await getPrisma().$queryRawUnsafe<Array<{ count: number }>>(
      `SELECT COUNT(*) as count FROM platform_connections WHERE accessTokenCipher IS NOT NULL AND accessTokenCipher NOT LIKE 'v1.%'`,
    )
    expect(Number(cipherRows[0]?.count ?? 0)).toBe(0)
    await app.close()
    vi.unstubAllGlobals()
  })
})

function json(data: unknown) {
  return new Response(JSON.stringify(data), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  })
}

function restore(name: string, value: string | undefined) {
  if (value === undefined) delete process.env[name]
  else process.env[name] = value
}
