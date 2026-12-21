import type { MetricSnapshot, Post } from '@/domain/entities'
import type { WeekStartDay } from '@/domain/enums'
import { isInCurrentWeek } from '@/domain/rules/week'
import { latestMetricValue } from '@/domain/metrics/progress'

export interface WeeklySummary {
  plannedCount: number
  publishedCount: number
  views: number | null
  reach: number | null
  engagements: number | null
  weightedEngagementRate: number | null
  plannedDateField: 'scheduledAt'
  publishedDateField: 'publishedAt'
}

function sumLatest(
  posts: Post[],
  snapshotsByPost: Map<string, MetricSnapshot[]>,
  metricKey: 'views' | 'reach' | 'engagements',
): number | null {
  let total = 0
  let sawValue = false
  for (const post of posts) {
    const value = latestMetricValue(snapshotsByPost.get(post.id) ?? [], metricKey)
    if (value === null) continue
    total += value
    sawValue = true
  }
  return sawValue ? total : null
}

export function buildWeeklySummary(
  posts: Post[],
  snapshots: MetricSnapshot[],
  weekStartDay: WeekStartDay,
  reference = new Date(),
  timeZone = 'UTC',
): WeeklySummary {
  const planned = posts.filter((post) =>
    isInCurrentWeek(post.scheduledAt, reference, weekStartDay, timeZone),
  )
  const published = posts.filter(
    (post) =>
      post.status === 'published' &&
      isInCurrentWeek(post.publishedAt, reference, weekStartDay, timeZone),
  )

  const snapshotsByPost = new Map<string, MetricSnapshot[]>()
  for (const snapshot of snapshots) {
    const list = snapshotsByPost.get(snapshot.postId) ?? []
    list.push(snapshot)
    snapshotsByPost.set(snapshot.postId, list)
  }

  const views = sumLatest(published, snapshotsByPost, 'views')
  const reach = sumLatest(published, snapshotsByPost, 'reach')
  const engagements = sumLatest(published, snapshotsByPost, 'engagements')
  const weightedEngagementRate =
    reach && reach > 0 && engagements !== null ? (engagements / reach) * 100 : null

  return {
    plannedCount: planned.length,
    publishedCount: published.length,
    views,
    reach,
    engagements,
    weightedEngagementRate,
    plannedDateField: 'scheduledAt',
    publishedDateField: 'publishedAt',
  }
}
