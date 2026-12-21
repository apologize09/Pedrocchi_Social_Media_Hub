import { describe, expect, it } from 'vitest'

import {
  DEMO_MARKER,
  seedDemoData,
  seedDemoIfWorkspaceEmpty,
  workspaceHasDemoData,
} from '@/application/demo/seedDemoData'
import { bootstrapLocalWorkspace } from '@/application/workspace/bootstrapLocalWorkspace'
import { resetDatabaseForTests } from '@/infrastructure/database/db'
import { createLocalRepositories } from '@/infrastructure/repositories/createLocalRepositories'

describe('seedDemoData', () => {
  it('requires confirmation and seeds marked demo records', async () => {
    const db = await resetDatabaseForTests()
    const repos = createLocalRepositories(db)
    const { workspace, brand } = await bootstrapLocalWorkspace(repos)
    const reference = new Date('2026-11-11T08:00:00.000Z')

    await expect(
      seedDemoData(repos, {
        workspaceId: workspace.id,
        brandId: brand.id,
        confirmed: false,
        referenceDate: reference,
      }),
    ).rejects.toThrow(/confirmation/i)

    const result = await seedDemoData(repos, {
      workspaceId: workspace.id,
      brandId: brand.id,
      confirmed: true,
      referenceDate: reference,
    })

    expect(result.skipped).toBe(false)
    expect(result.creators).toBe(3)
    expect(result.campaigns).toBe(2)
    expect(result.posts).toBeGreaterThan(10)
    expect(result.metricSnapshots).toBeGreaterThan(20)

    const posts = await repos.posts.list({ workspaceId: workspace.id, brandId: brand.id, pageSize: 100 })
    expect(posts.items.every((post) => post.title.includes(DEMO_MARKER))).toBe(true)

    const creators = await repos.creators.listByBrand(brand.id)
    expect(creators.some((creator) => creator.name.includes(DEMO_MARKER))).toBe(true)

    const snapshots = await repos.metricSnapshots.listByBrand(brand.id)
    expect(snapshots.some((snap) => snap.sourceLabel?.includes(DEMO_MARKER))).toBe(true)

    // empty metric stays absent (null semantics): TikTok Quiet Morning has no saves
    const quiet = posts.items.find((post) => post.title.includes('Quiet Morning'))
    expect(quiet).toBeTruthy()
    const quietSnaps = snapshots.filter((snap) => snap.postId === quiet!.id)
    expect(quietSnaps.some((snap) => snap.metricKey === 'saves')).toBe(false)
    expect(quietSnaps.some((snap) => snap.metricKey === 'views')).toBe(true)

    const second = await seedDemoData(repos, {
      workspaceId: workspace.id,
      brandId: brand.id,
      confirmed: true,
      referenceDate: reference,
    })
    expect(second.skipped).toBe(true)
  })

  it('seeds labeled demo records when the workspace has no posts', async () => {
    const db = await resetDatabaseForTests()
    const repos = createLocalRepositories(db)
    const { workspace, brand } = await bootstrapLocalWorkspace(repos)

    const result = await seedDemoIfWorkspaceEmpty(repos, {
      workspaceId: workspace.id,
      brandId: brand.id,
      referenceDate: new Date('2026-11-11T08:00:00.000Z'),
    })

    expect(result?.skipped).toBe(false)
    expect(result?.posts).toBeGreaterThan(10)
    expect(await workspaceHasDemoData(repos, workspace.id, brand.id)).toBe(true)

    const second = await seedDemoIfWorkspaceEmpty(repos, {
      workspaceId: workspace.id,
      brandId: brand.id,
    })
    expect(second).toBeNull()
  })

  it('does not seed demo records when the workspace already has posts', async () => {
    const db = await resetDatabaseForTests()
    const repos = createLocalRepositories(db)
    const { workspace, brand } = await bootstrapLocalWorkspace(repos)
    await repos.posts.create({
      workspaceId: workspace.id,
      brandId: brand.id,
      title: 'Owner post',
      platform: 'instagram',
      contentType: 'reel',
      status: 'draft',
      hashtags: [],
      assetIds: [],
      assetLinks: [],
    })

    const result = await seedDemoIfWorkspaceEmpty(repos, {
      workspaceId: workspace.id,
      brandId: brand.id,
    })
    expect(result).toBeNull()

    const posts = await repos.posts.list({
      workspaceId: workspace.id,
      brandId: brand.id,
      pageSize: 50,
    })
    expect(posts.total).toBe(1)
    expect(posts.items[0]?.title).toBe('Owner post')
  })
})
