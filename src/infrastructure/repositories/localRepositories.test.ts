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
    const validated = validateBackupPayload(JSON.parse(json))
    expect(validated.ok).toBe(true)
    if (!validated.ok) return

    expect(validated.preview.counts.posts).toBe(2)
    expect(validated.preview.counts.metricSnapshots).toBe(1)

    await expect(restoreWorkspaceBackup(repos, validated.backup, false)).rejects.toThrow(
      /confirmation/i,
    )

    await restoreWorkspaceBackup(repos, validated.backup, true)
    const afterRestore = await repos.posts.list({ workspaceId: workspace.id })
    expect(afterRestore.total).toBe(2)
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
