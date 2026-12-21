import type { AppRepositories } from '@/application/ports'
import { listAllPosts } from '@/application/posts/listAllPosts'

/**
 * Soft-delete a creator and unassign linked posts (content stays as Unassigned).
 */
export async function deleteCreator(
  repos: AppRepositories,
  creatorId: string,
): Promise<{ unassignedPostCount: number }> {
  const creator = await repos.creators.getById(creatorId)
  if (!creator || creator.deletedAt) {
    return { unassignedPostCount: 0 }
  }

  const posts = await listAllPosts(repos.posts, {
    workspaceId: creator.workspaceId,
    brandId: creator.brandId,
  })
  const linkedIds = posts
    .filter((post) => post.creatorId === creatorId)
    .map((post) => post.id)

  if (linkedIds.length > 0) {
    await repos.posts.bulkUpdate(linkedIds, { creatorId: undefined })
  }

  await repos.creators.softDelete(creatorId)
  return { unassignedPostCount: linkedIds.length }
}
