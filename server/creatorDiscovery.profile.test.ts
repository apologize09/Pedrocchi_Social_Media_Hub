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

const tempDir = mkdtempSync(path.join(tmpdir(), 'pedrocchi-public-profile-'))
const dbFile = path.join(tempDir, 'test.db')

describe('Public creator profile preview and save', () => {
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

  it('previews a public homepage and saves the visible fields when binding', async () => {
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

    const repos = createPrismaRepositories(getPrisma())
    const boot = await bootstrapLocalWorkspace(repos)
    const creator = await repos.creators.upsert({
      id: 'creator-public-profile',
      workspaceId: boot.workspace.id,
      brandId: boot.brand.id,
      name: 'Public Profile Creator',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    })
    const app = await buildServer()

    const preview = await app.inject({
      method: 'POST',
      url: '/api/creator-discovery/profile-preview',
      payload: {
        brandId: boot.brand.id,
        url: 'https://www.youtube.com/@pedrocchi',
      },
    })
    expect(preview.statusCode).toBe(200)
    expect(preview.json().data.profile.displayName).toBe('Pedrocchi Channel')
    expect(preview.json().data.profile.bio).toBe('Cafe videos')

    const bound = await app.inject({
      method: 'POST',
      url: `/api/creators/${creator.id}/accounts`,
      payload: {
        brandId: boot.brand.id,
        url: 'https://www.youtube.com/@pedrocchi',
      },
    })
    expect(bound.statusCode).toBe(200)
    expect(bound.json().data.displayName).toBe('Pedrocchi Channel')
    expect(bound.json().data.avatarUrl).toBe('https://example.com/pedrocchi.png')
    expect(bound.json().data.bio).toBe('Cafe videos')
    expect(bound.json().data.profileSource).toBe('public_page')

    const saved = await getPrisma().creatorPlatformAccount.findFirst()
    expect(saved?.displayName).toBe('Pedrocchi Channel')
    expect(saved?.bio).toBe('Cafe videos')
    await app.close()
  })
})
