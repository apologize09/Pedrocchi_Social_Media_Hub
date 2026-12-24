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

const tempDir = mkdtempSync(path.join(tmpdir(), 'pedrocchi-intel-sync-history-'))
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

describe('Creator intelligence sync history', () => {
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

  it('lists public sync job logs, retries collection, and leaves posts unchanged', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        return new Response(
          `<html><script>var ytInitialData = {"contents":{"tabRenderer":{}}};</script></html>`,
          { status: 200, headers: { 'content-type': 'text/html' } },
        )
      }),
    )
    const prisma = getPrisma()
    const repos = createPrismaRepositories(prisma)
    const boot = await bootstrapLocalWorkspace(repos)
    const now = new Date()
    const creator = await prisma.creator.create({
      data: {
        id: createId(),
        workspaceId: boot.workspace.id,
        brandId: boot.brand.id,
        name: 'History Creator',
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
        platformUserId: 'UC-history',
        profileUrl: 'https://www.youtube.com/channel/UC-history',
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
    expect(queued.statusCode).toBe(200)
    const job = queued.json().data as { id: string; status: string }
    expect(job.status).toBe('queued')

    const listed = await app.inject({
      method: 'GET',
      url: `/api/creator-sync/jobs?brandId=${boot.brand.id}`,
    })
    expect(listed.json().data).toHaveLength(1)
    expect(JSON.stringify(listed.json())).not.toMatch(/cipher|accessToken|refreshToken/i)

    const logs = await app.inject({
      method: 'GET',
      url: `/api/creator-sync/jobs/${job.id}/logs?brandId=${boot.brand.id}`,
    })
    expect(logs.statusCode).toBe(200)
    expect(logs.json().data[0]?.message).toContain('queued')

    const runner = createSyncJobRunner(prisma, 'history-worker')
    await runner.runOnce()
    const finished = await prisma.creatorSyncJob.findUnique({ where: { id: job.id } })
    expect(finished?.status).toBe('succeeded')

    const retried = await app.inject({
      method: 'POST',
      url: `/api/creator-sync/jobs/${job.id}/retry`,
      payload: { brandId: boot.brand.id },
    })
    expect(retried.statusCode).toBe(200)
    expect(retried.json().data.status).toBe('queued')
    expect(await prisma.post.count()).toBe(postsBefore)

    await app.close()
    vi.unstubAllGlobals()
  })
})
