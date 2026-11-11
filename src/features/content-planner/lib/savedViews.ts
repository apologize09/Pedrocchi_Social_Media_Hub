import type { Post } from '@/domain/entities'
import type { WeekStartDay } from '@/domain/enums'
import { isInCurrentWeek, needsAttention } from '@/domain/rules/week'

export type SavedViewId = 'all' | 'this_week' | 'needs_attention' | 'published'

export function applySavedView(
  posts: Post[],
  view: SavedViewId,
  weekStartDay: WeekStartDay,
  reference = new Date(),
): Post[] {
  switch (view) {
    case 'published':
      return posts.filter((post) => post.status === 'published')
    case 'needs_attention':
      return posts.filter((post) => needsAttention(post))
    case 'this_week':
      return posts.filter(
        (post) =>
          isInCurrentWeek(post.scheduledAt, reference, weekStartDay) ||
          isInCurrentWeek(post.publishedAt, reference, weekStartDay),
      )
    case 'all':
    default:
      return posts
  }
}
