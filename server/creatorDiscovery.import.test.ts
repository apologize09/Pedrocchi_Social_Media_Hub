import { execSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { bootstrapLocalWorkspace } from '../src/application/workspace/bootstrapLocalWorkspace.ts'
import { buildServer } from './app.ts'
import { deleteCreatorIntelRecords } from './intelTables.ts'
import { disconnectPrisma, enableSqliteForeignKeys, getPrisma } from './prisma.ts'
import { createPrismaRepositories } from './repositories.ts'

const tempDir = mkdtempSync(path.join(tmpdir(), 'pedrocchi-intel-import-'))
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

describe('Creator discovery URL import', () => {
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

  it('imports four platform URLs as pending candidates and rejects unsafe URLs', async () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    const repos = createPrismaRepositories(getPrisma())
    const boot = await bootstrapLocalWorkspace(repos)
    const app = await buildServer()

    const urls = [
      'https://www.youtube.com/channel/UCabcdefghijklmnopqrstuv',
      'https://www.instagram.com/pedrocchi/',
      'https://www.facebook.com/pedrocchi.page',
      'https://www.tiktok.com/@pedrocchi',
    ]
    for (const url of urls) {
      const response = await app.inject({
        method: 'POST',
        url: '/api/creator-discovery/import-url',
        payload: { brandId: boot.brand.id, url },
      })
      expect(response.statusCode).toBe(200)
      expect(response.json().data.status).toBe('pending')
    }

    for (const url of [
      'http://www.youtube.com/@demo',
      'javascript:alert(1)',
      'https://evil.example/x',
      'https://vm.tiktok.com/ZMabcdef/',
    ]) {
      const response = await app.inject({
        method: 'POST',
        url: '/api/creator-discovery/import-url',
        payload: { brandId: boot.brand.id, url },
      })
      expect(response.statusCode).toBe(400)
    }

    const listed = await app.inject({
      method: 'GET',
      url: `/api/creator-discovery/candidates?brandId=${boot.brand.id}`,
    })
    expect(listed.json().data.total).toBe(4)
    expect(await getPrisma().post.count()).toBe(0)
    expect(fetchSpy).not.toHaveBeenCalled()
    vi.unstubAllGlobals()
    await app.close()
  })

  it('dedupes the same URL and creates one account on accept', async () => {
    const prisma = getPrisma()
    const repos = createPrismaRepositories(prisma)
    const boot = await bootstrapLocalWorkspace(repos)
    const creator = await repos.creators.upsert({
      id: 'creator-import',
      workspaceId: boot.workspace.id,
      brandId: boot.brand.id,
      name: 'Imported creator',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    })
    const app = await buildServer()
    const payload = {
      brandId: boot.brand.id,
      url: 'https://www.youtube.com/channel/UCabcdefghijklmnopqrstuv',
    }
    const first = await app.inject({
      method: 'POST',
      url: '/api/creator-discovery/import-url',
      payload,
    })
    const second = await app.inject({
      method: 'POST',
      url: '/api/creator-discovery/import-url',
      payload: { ...payload, url: 'https://youtube.com/channel/UCabcdefghijklmnopqrstuv/' },
    })
    expect(first.json().data.id).toBe(second.json().data.id)
    expect(await prisma.creatorDiscoveryCandidate.count()).toBe(1)

    const accepted = await app.inject({
      method: 'POST',
      url: `/api/creator-discovery/candidates/${first.json().data.id}/accept`,
      payload: { brandId: boot.brand.id, creatorId: creator.id },
    })
    expect(accepted.statusCode).toBe(200)
    expect(accepted.json().data.account.platformUserId).toBe('UCabcdefghijklmnopqrstuv')

    const again = await app.inject({
      method: 'POST',
      url: `/api/creator-discovery/candidates/${first.json().data.id}/accept`,
      payload: { brandId: boot.brand.id, creatorId: creator.id },
    })
    expect(again.statusCode).toBe(200)
    expect(await prisma.creatorPlatformAccount.count()).toBe(1)

    const accounts = await app.inject({
      method: 'GET',
      url: `/api/creators/${creator.id}/accounts?brandId=${boot.brand.id}`,
    })
    expect(accounts.json().data).toHaveLength(1)
    expect(await prisma.post.count()).toBe(0)
    await app.close()
  })

  it('rejects content URLs without an account id, rejects candidates, and blocks foreign origins', async () => {
    const prisma = getPrisma()
    const repos = createPrismaRepositories(prisma)
    const boot = await bootstrapLocalWorkspace(repos)
    const creator = await repos.creators.upsert({
      id: 'creator-content',
      workspaceId: boot.workspace.id,
      brandId: boot.brand.id,
      name: 'Content creator',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    })
    const app = await buildServer()

    const imported = await app.inject({
      method: 'POST',
      url: '/api/creator-discovery/import-url',
      payload: { brandId: boot.brand.id, url: 'https://www.youtube.com/watch?v=dQw4w9wgXcQ' },
    })
    expect(imported.statusCode).toBe(200)
    expect(imported.json().data.platformUserId).toBeNull()

    const accepted = await app.inject({
      method: 'POST',
      url: `/api/creator-discovery/candidates/${imported.json().data.id}/accept`,
      payload: { brandId: boot.brand.id, creatorId: creator.id },
    })
    expect(accepted.statusCode).toBe(400)

    const rejected = await app.inject({
      method: 'POST',
      url: `/api/creator-discovery/candidates/${imported.json().data.id}/reject`,
      payload: { brandId: boot.brand.id },
    })
    expect(rejected.statusCode).toBe(200)
    expect(rejected.json().data.status).toBe('rejected')

    const bound = await app.inject({
      method: 'POST',
      url: `/api/creators/${creator.id}/accounts`,
      payload: { brandId: boot.brand.id, url: 'https://www.instagram.com/pedrocchi' },
    })
    expect(bound.statusCode).toBe(200)
    expect(bound.json().data.platformUserId).toBe('pedrocchi')
    expect(await prisma.post.count()).toBe(0)

    const foreign = await app.inject({
      method: 'POST',
      url: '/api/creator-discovery/import-url',
      headers: { origin: 'https://evil.example' },
      payload: { brandId: boot.brand.id, url: 'https://www.youtube.com/@demo' },
    })
    expect(foreign.statusCode).toBe(403)
    await app.close()
  })

  it('deletes a discovery candidate without removing a bound platform account', async () => {
    const prisma = getPrisma()
    const repos = createPrismaRepositories(prisma)
    const boot = await bootstrapLocalWorkspace(repos)
    const creator = await repos.creators.upsert({
      id: 'creator-delete-candidate',
      workspaceId: boot.workspace.id,
      brandId: boot.brand.id,
      name: 'Delete candidate creator',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    })
    const app = await buildServer()

    const imported = await app.inject({
      method: 'POST',
      url: '/api/creator-discovery/import-url',
      payload: { brandId: boot.brand.id, url: 'https://www.youtube.com/@deletehandle' },
    })
    expect(imported.statusCode).toBe(200)
    const candidateId = imported.json().data.id as string

    const accepted = await app.inject({
      method: 'POST',
      url: `/api/creator-discovery/candidates/${candidateId}/accept`,
      payload: { brandId: boot.brand.id, creatorId: creator.id },
    })
    expect(accepted.statusCode).toBe(200)
    expect(accepted.json().data.candidate.matchedCreatorId).toBe(creator.id)

    const deleted = await app.inject({
      method: 'POST',
      url: `/api/creator-discovery/candidates/${candidateId}/delete`,
      payload: { brandId: boot.brand.id },
    })
    expect(deleted.statusCode).toBe(200)
    expect(deleted.json().data.id).toBe(candidateId)
    expect(await prisma.creatorDiscoveryCandidate.count()).toBe(0)
    expect(await prisma.creatorPlatformAccount.count()).toBe(1)
    await app.close()
  })
})
