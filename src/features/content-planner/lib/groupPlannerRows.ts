import type { Post } from '@/domain/entities'
import { PLATFORMS, type Platform } from '@/domain/enums'

export type PlannerRow = {
  /** Stable table row id: contentGroupId when grouped, otherwise post id. */
  id: string
  posts: Post[]
  primary: Post
}

const platformOrder = new Map(PLATFORMS.map((platform, index) => [platform, index]))

function sortByPlatform(posts: Post[]): Post[] {
  return [...posts].sort((left, right) => {
    const leftRank = platformOrder.get(left.platform) ?? Number.MAX_SAFE_INTEGER
    const rightRank = platformOrder.get(right.platform) ?? Number.MAX_SAFE_INTEGER
    if (leftRank !== rightRank) return leftRank - rightRank
    return left.id.localeCompare(right.id)
  })
}

/** Expand filtered hits so each content group keeps all sibling platforms. */
export function expandContentGroups(filtered: Post[], allPosts: Post[]): Post[] {
  const byGroup = new Map<string, Post[]>()
  for (const post of allPosts) {
    if (!post.contentGroupId) continue
    const list = byGroup.get(post.contentGroupId) ?? []
    list.push(post)
    byGroup.set(post.contentGroupId, list)
  }

  const expanded = new Map<string, Post>()
  for (const post of filtered) {
    if (post.contentGroupId) {
      for (const sibling of byGroup.get(post.contentGroupId) ?? [post]) {
        expanded.set(sibling.id, sibling)
      }
    } else {
      expanded.set(post.id, post)
    }
  }
  return [...expanded.values()]
}

export function groupPlannerRows(posts: Post[], orderHint: Post[] = posts): PlannerRow[] {
  const groups = new Map<string, Post[]>()
  for (const post of posts) {
    const key = post.contentGroupId ?? post.id
    const list = groups.get(key) ?? []
    list.push(post)
    groups.set(key, list)
  }

  const seen = new Set<string>()
  const order: string[] = []
  for (const post of orderHint) {
    const key = post.contentGroupId ?? post.id
    if (!groups.has(key) || seen.has(key)) continue
    seen.add(key)
    order.push(key)
  }
  for (const key of groups.keys()) {
    if (!seen.has(key)) order.push(key)
  }

  return order.map((id) => {
    const groupPosts = sortByPlatform(groups.get(id) ?? [])
    return {
      id,
      posts: groupPosts,
      primary: groupPosts[0]!,
    }
  })
}

export function platformsOfRow(row: PlannerRow): Platform[] {
  return row.posts.map((post) => post.platform)
}
