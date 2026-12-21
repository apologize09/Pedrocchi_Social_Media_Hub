import { describe, expect, it } from 'vitest'

import {
  exportWorkspaceBackupJson,
  restoreWorkspaceBackup,
  validateBackupPayload,
} from '@/application/backup/workspaceBackup'
import { bootstrapLocalWorkspace } from '@/application/workspace/bootstrapLocalWorkspace'
import { createId, nowIso } from '@/domain/ids'
import { resetDatabaseForTests } from '@/infrastructure/database/db'
import { createLocalRepositories } from '@/infrastructure/repositories/createLocalRepositories'

describe('local repositories and backup', () => {
  it('bootstraps a local workspace and brand once', async () => {
    const db = await resetDatabaseForTests()
    const repos = createLocalRepositories(db)

    const first = await bootstrapLocalWorkspace(repos)
    const second = await bootstrapLocalWorkspace(repos)

    expect(first.created).toBe(true)
    expect(second.created).toBe(false)
    expect(second.workspace.id).toBe(first.workspace.id)
    expect(second.brand.name).toBe('Pedrocchi')
  })

  it('supports post CRUD soft-delete restore duplicate and backup round-trip', async () => {
    const db = await resetDatabaseForTests()
    const repos = createLocalRepositories(db)
    const { workspace, brand } = await bootstrapLocalWorkspace(repos)

    const created = await repos.posts.create({
      workspaceId: workspace.id,
      brandId: brand.id,
      title: 'First post',
      platform: 'tiktok',
      contentType: 'short_video',
      status: 'planned',
      hashtags: ['launch'],
      assetIds: [],
      assetLinks: [],
      scheduledAt: nowIso(),
    })

    await repos.metricSnapshots.create({
      id: createId(),
      workspaceId: workspace.id,
      brandId: brand.id,
      postId: created.id,
      platform: 'tiktok',
      metricKey: 'views',
      metricValue: 120,
      capturedAt: nowIso(),
      source: 'manual',
      createdAt: nowIso(),
    })

    await repos.posts.softDelete([created.id])
    const deletedList = await repos.posts.list({ workspaceId: workspace.id })
    expect(deletedList.total).toBe(0)

    await repos.posts.restore([created.id])
    const restored = await repos.posts.getById(created.id)
    expect(restored?.deletedAt).toBeUndefined()

    const duplicate = await repos.posts.duplicate(created.id)
    expect(duplicate.id).not.toBe(created.id)
    expect(duplicate.title).toContain('(copy)')

    const json = await exportWorkspaceBackupJson(repos)
    const parsed = JSON.parse(json) as {
      schemaVersion: number
      appVersion: string
      checksum: string
      counts: { posts: number }
    }
    expect(parsed.schemaVersion).toBe(2)
    expect(parsed.appVersion).toBe('0.0.0')
    expect(parsed.checksum).toMatch(/^[a-f0-9]{64}$/)
    expect(parsed.counts.posts).toBe(2)

    const validated = await validateBackupPayload(parsed)
    expect(validated.ok).toBe(true)
    if (!validated.ok) return

    expect(validated.preview.counts.posts).toBe(2)
    expect(validated.preview.counts.metricSnapshots).toBe(1)
    expect(validated.preview.checksumVerified).toBe(true)

    await expect(restoreWorkspaceBackup(repos, validated.backup, false)).rejects.toThrow(
      /confirmation/i,
    )

    const restoreResult = await restoreWorkspaceBackup(repos, validated.backup, true)
    expect(restoreResult.preRestoreJson).toContain('"schemaVersion": 2')
    const afterRestore = await repos.posts.list({ workspaceId: workspace.id })
    expect(afterRestore.total).toBe(2)
  })

  it('rejects a backup whose checksum or counts were altered', async () => {
    const db = await resetDatabaseForTests()
    const repos = createLocalRepositories(db)
    await bootstrapLocalWorkspace(repos)

    const json = await exportWorkspaceBackupJson(repos)
    const parsed = JSON.parse(json) as {
      checksum: string
      counts: { posts: number }
      posts: unknown[]
    }

    const badChecksum = await validateBackupPayload({
      ...parsed,
      checksum: 'a'.repeat(64),
    })
    expect(badChecksum.ok).toBe(false)
    if (!badChecksum.ok) {
      expect(badChecksum.error).toMatch(/checksum/i)
    }

    const badCounts = await validateBackupPayload({
      ...parsed,
      counts: { ...parsed.counts, posts: parsed.counts.posts + 1 },
    })
    expect(badCounts.ok).toBe(false)
    if (!badCounts.ok) {
      expect(badCounts.error).toMatch(/counts/i)
    }
  })

  it('accepts a legacy schemaVersion 1 backup without checksum', async () => {
    const db = await resetDatabaseForTests()
    const repos = createLocalRepositories(db)
    const { workspace } = await bootstrapLocalWorkspace(repos)
    const current = await repos.backup.exportBackup()

    const legacy = {
      schemaVersion: 1,
      exportedAt: workspace.createdAt,
      workspace: current.workspace,
      brands: current.brands,
      posts: current.posts,
      metricSnapshots: current.metricSnapshots,
      creators: current.creators,
      campaigns: current.campaigns,
      assets: current.assets,
      tags: current.tags,
    }

    const validated = await validateBackupPayload(legacy)
    expect(validated.ok).toBe(true)
    if (!validated.ok) return
    expect(validated.preview.legacy).toBe(true)
    expect(validated.preview.checksumVerified).toBe(false)

    await restoreWorkspaceBackup(repos, validated.backup, true)
    const after = await repos.backup.exportBackup()
    expect(after.workspace.id).toBe(workspace.id)
  })

  it('rolls back the workspace when restored counts do not match the preview', async () => {
    const db = await resetDatabaseForTests()
    const repos = createLocalRepositories(db)
    const { workspace, brand } = await bootstrapLocalWorkspace(repos)

    await repos.posts.create({
      workspaceId: workspace.id,
      brandId: brand.id,
      title: 'Keep after rollback',
      platform: 'instagram',
      contentType: 'reel',
      status: 'draft',
      hashtags: [],
      assetIds: [],
      assetLinks: [],
    })

    const incoming = JSON.parse(await exportWorkspaceBackupJson(repos)) as unknown
    await repos.posts.create({
      workspaceId: workspace.id,
      brandId: brand.id,
      title: 'Current extra post',
      platform: 'youtube',
      contentType: 'long_video',
      status: 'planned',
      hashtags: [],
      assetIds: [],
      assetLinks: [],
    })

    const validated = await validateBackupPayload(incoming)
    expect(validated.ok).toBe(true)
    if (!validated.ok) return

    let exportCalls = 0
    const originalExport = repos.backup.exportBackup.bind(repos.backup)
    repos.backup.exportBackup = async () => {
      const records = await originalExport()
      exportCalls += 1
      if (exportCalls === 2) {
        return { ...records, posts: [] }
      }
      return records
    }

    await expect(restoreWorkspaceBackup(repos, validated.backup, true)).rejects.toThrow(
      /counts/i,
    )

    const listed = await repos.posts.list({ workspaceId: workspace.id, pageSize: 100 })
    expect(listed.items.map((post) => post.title).sort()).toEqual([
      'Current extra post',
      'Keep after rollback',
    ])
  })

  it('lists more than 200 posts when callers request a larger page or all pages', async () => {
    const db = await resetDatabaseForTests()
    const repos = createLocalRepositories(db)
    const { workspace, brand } = await bootstrapLocalWorkspace(repos)

    for (let index = 0; index < 210; index += 1) {
      await repos.posts.create({
        workspaceId: workspace.id,
        brandId: brand.id,
        title: `Bulk ${index}`,
        platform: 'instagram',
        contentType: 'reel',
        status: 'draft',
        hashtags: [],
        assetIds: [],
        assetLinks: [],
      })
    }

    const listed = await repos.posts.list({
      workspaceId: workspace.id,
      brandId: brand.id,
      page: 1,
      pageSize: 1000,
    })
    expect(listed.total).toBe(210)
    expect(listed.items).toHaveLength(210)
  })
})
