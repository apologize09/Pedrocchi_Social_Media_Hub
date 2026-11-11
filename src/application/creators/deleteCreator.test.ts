import { describe, expect, it } from 'vitest'

import { deleteCreator } from '@/application/creators/deleteCreator'
import { bootstrapLocalWorkspace } from '@/application/workspace/bootstrapLocalWorkspace'
import { resetDatabaseForTests } from '@/infrastructure/database/db'
import { createLocalRepositories } from '@/infrastructure/repositories/createLocalRepositories'

describe('deleteCreator', () => {
  it('soft-deletes creator and unassigns linked posts', async () => {
    const db = await resetDatabaseForTests()
    const repos = createLocalRepositories(db)
    const boot = await bootstrapLocalWorkspace(repos)
    const now = new Date().toISOString()

    const creator = await repos.creators.upsert({
      id: 'creator-1',
      workspaceId: boot.workspace.id,
      brandId: boot.brand.id,
      name: 'Ada',
      roleLabel: 'editor',
      createdAt: now,
      updatedAt: now,
    })
    const post = await repos.posts.create({
      workspaceId: boot.workspace.id,
      brandId: boot.brand.id,
      title: 'Linked',
      platform: 'instagram',
      contentType: 'reel',
      status: 'draft',
      creatorId: creator.id,
      hashtags: [],
      assetIds: [],
      assetLinks: [],
    })

    const result = await deleteCreator(repos, creator.id)
    expect(result.unassignedPostCount).toBe(1)

    const listed = await repos.creators.listByBrand(boot.brand.id)
    expect(listed.find((item) => item.id === creator.id)).toBeUndefined()

    const deleted = await repos.creators.getById(creator.id)
    expect(deleted?.deletedAt).toBeTruthy()

    const updatedPost = await repos.posts.getById(post.id)
    expect(updatedPost?.creatorId).toBeUndefined()
  })
})
