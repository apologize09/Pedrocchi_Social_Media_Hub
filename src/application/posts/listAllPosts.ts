import type { PostListQuery, PostRepository } from '@/application/ports'
import type { Post } from '@/domain/entities'

const LIST_PAGE_SIZE = 500

/** Load every matching post page. Callers must not assume a single capped page is complete. */
export async function listAllPosts(
  posts: PostRepository,
  query: Omit<PostListQuery, 'page' | 'pageSize'>,
): Promise<Post[]> {
  const items: Post[] = []
  let page = 1
  let total = Number.POSITIVE_INFINITY

  while (items.length < total) {
    const result = await posts.list({
      ...query,
      page,
      pageSize: LIST_PAGE_SIZE,
    })
    items.push(...result.items)
    total = result.total
    if (result.items.length === 0) break
    page += 1
  }

  return items
}
