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

const tempDir = mkdtempSync(path.join(tmpdir(), 'pedrocchi-intel-rebind-'))
const dbFile = path.join(tempDir, 'test.db')

function stubPublicProfile() {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => {
      return new Response(
        `<html><head>
          <meta property="og:title" content="Pedrocchi Channel">
          <meta property="og:image" content="https://example.com/pedrocchi.png">
          <meta property="og:description" content="Cafe videos">
        </head></html>`,
        { status: 200, headers: { 'content-type': 'text/html' } },
      )
    }),
  )
}

describe('Rebind platform accounts after a creator is deleted', () => {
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
    const prisma = getPrisma()
    await deleteCreatorIntelRecords(prisma)
    await prisma.creator.deleteMany()
    await prisma.brand.deleteMany()
    await prisma.workspace.deleteMany()
    vi.unstubAllGlobals()
  })

  afterAll(async () => {
    vi.unstubAllGlobals()
    await disconnectPrisma()
    rmSync(tempDir, { recursive: true, force: true })
  })

  it('shows the deleted creator name and lets the account and works move to another creator', async () => {
    stubPublicProfile()
    const prisma = getPrisma()
    const repos = createPrismaRepositories(prisma)
    const boot = await bootstrapLocalWorkspace(repos)
    const now = new Date().toISOString()
    const first = await repos.creators.upsert({
      id: 'creator-deleted',
      workspaceId: boot.workspace.id,
      brandId: boot.brand.id,
      name: 'Original Creator',
      createdAt: now,
      updatedAt: now,
    })
    const second = await repos.creators.upsert({
      id: 'creator-live',
      workspaceId: boot.workspace.id,
      brandId: boot.brand.id,
      name: 'Replacement Creator',
      createdAt: now,
      updatedAt: now,
    })
    const app = await buildServer()

    const bound = await app.inject({
      method: 'POST',
      url: `/api/creators/${first.id}/accounts`,
      payload: { brandId: boot.brand.id, url: 'https://www.youtube.com/@pedrocchi' },
    })
    expect(bound.statusCode).toBe(200)
    const accountId = bound.json().data.id as string
    const contentId = createId()
    await prisma.creatorContent.create({
      data: {
        id: contentId,
        workspaceId: boot.workspace.id,
        brandId: boot.brand.id,
        creatorId: first.id,
        platformAccountId: accountId,
        platform: 'youtube',
        platformContentId: 'vid-rebind',
        title: 'Rebound work',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    })

    await repos.creators.softDelete(first.id)

    const analytics = await app.inject({
      method: 'GET',
      url: `/api/creator-intel/analytics?brandId=${boot.brand.id}`,
    })
    expect(analytics.statusCode).toBe(200)
    const payload = analytics.json().data as {
      byCreator: Array<{ creatorId: string; creatorName: string; creatorDeleted: boolean }>
      topContents: Array<{ creatorName: string; creatorDeleted: boolean }>
      orphanedAccounts: Array<{ id: string; creatorName: string; contentCount: number }>
    }
    expect(payload.byCreator[0]?.creatorName).toBe('Original Creator')
    expect(payload.byCreator[0]?.creatorDeleted).toBe(true)
    expect(payload.topContents[0]?.creatorName).toBe('Original Creator')
    expect(payload.topContents[0]?.creatorDeleted).toBe(true)
    expect(payload.orphanedAccounts).toEqual([
      expect.objectContaining({
        id: accountId,
        creatorName: 'Original Creator',
        contentCount: 1,
      }),
    ])

    const rebound = await app.inject({
      method: 'POST',
      url: `/api/creators/${second.id}/accounts`,
      payload: { brandId: boot.brand.id, url: 'https://www.youtube.com/@pedrocchi' },
    })
    expect(rebound.statusCode).toBe(200)
    expect(rebound.json().data.creatorId).toBe(second.id)
    expect((await prisma.creatorContent.findUnique({ where: { id: contentId } }))?.creatorId).toBe(
      second.id,
    )

    const conflictCreator = await repos.creators.upsert({
      id: 'creator-other',
      workspaceId: boot.workspace.id,
      brandId: boot.brand.id,
      name: 'Other Creator',
      createdAt: now,
      updatedAt: now,
    })
    const conflict = await app.inject({
      method: 'POST',
      url: `/api/creators/${conflictCreator.id}/accounts`,
      payload: { brandId: boot.brand.id, url: 'https://www.youtube.com/@pedrocchi' },
    })
    expect(conflict.statusCode).toBe(409)

    await repos.creators.softDelete(second.id)
    const explicit = await app.inject({
      method: 'POST',
      url: `/api/creator-accounts/${accountId}/rebind`,
      payload: { brandId: boot.brand.id, creatorId: conflictCreator.id },
    })
    expect(explicit.statusCode).toBe(200)
    expect(explicit.json().data.creatorId).toBe(conflictCreator.id)
    expect((await prisma.creatorPlatformAccount.findUnique({ where: { id: accountId } }))?.creatorId).toBe(
      conflictCreator.id,
    )

    await app.close()
  })
})
