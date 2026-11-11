import {
  addDays,
  eachDayOfInterval,
  eachMonthOfInterval,
  eachWeekOfInterval,
  endOfDay,
  endOfMonth,
  format,
  isWithinInterval,
  parseISO,
  startOfDay,
  startOfMonth,
  startOfWeek,
  subDays,
} from 'date-fns'

import type { Campaign, Creator, MetricSnapshot, Post } from '@/domain/entities'
import type {
  ContentType,
  MetricKey,
  Platform,
  WeekStartDay,
} from '@/domain/enums'
import { latestMetricValue } from '@/domain/metrics/progress'
import { needsAttention } from '@/domain/rules/week'

export type DatePreset = 'last7' | 'last30' | 'thisWeek' | 'thisMonth' | 'custom'
export type TrendGranularity = 'day' | 'week' | 'month'

export interface DateRange {
  start: Date
  end: Date
  /** Inclusive start, inclusive end (by calendar day in local/workspace display). */
  inclusive: true
  label: string
}

export interface AnalyticsFilters {
  platform: Platform | 'all'
  contentType: ContentType | 'all'
  creatorId: string | 'all' | 'unassigned'
  campaignId: string | 'all' | 'unassigned'
}

export interface CoverageStats {
  eligiblePublished: number
  withViews: number
  withReach: number
  withImpressions: number
  withEngagementComponents: number
  withAnySnapshotInPeriod: number
  pctViews: number | null
  pctReach: number | null
  pctImpressions: number | null
  pctEngagementComponents: number | null
  pctAnySnapshot: number | null
}

export interface MetricTotals {
  views: number | null
  reach: number | null
  impressions: number | null
  likes: number | null
  comments: number | null
  shares: number | null
  saves: number | null
  engagements: number | null
  engagementsPartial: boolean
  weightedEngagementRateByReach: number | null
  weightedEngagementRateByViews: number | null
  averageViewsPerPost: number | null
  targetAchievement: number | null
  publishedCount: number
  plannedCount: number
}

export interface PeriodComparison {
  current: number | null
  previous: number | null
  delta: number | null
  deltaPercent: number | null
}

export interface GroupMetricRow {
  key: string
  label: string
  publishedCount: number
  views: number | null
  reach: number | null
  impressions: number | null
  engagements: number | null
  engagementsPartial: boolean
  weightedEngagementRateByReach: number | null
}

export interface TrendPoint {
  key: string
  label: string
  publishedCount: number
  views: number | null
  reach: number | null
  engagements: number | null
}

export interface CreatorRankRow {
  creatorId: string | null
  creatorName: string
  publishedCount: number
  views: number | null
  reach: number | null
  engagements: number | null
  weightedEngagementRateByReach: number | null
  averageViewsPerPost: number | null
  targetAchievement: number | null
  lastPublishedAt: string | null
}

export interface TopPostRow {
  postId: string
  title: string
  platform: Platform
  publishedAt?: string
  metricKey: MetricKey
  metricValue: number | null
}

function pct(numerator: number, denominator: number): number | null {
  if (denominator <= 0) return null
  return (numerator / denominator) * 100
}

function addNullable(a: number | null, b: number | null): number | null {
  if (a === null && b === null) return null
  return (a ?? 0) + (b ?? 0)
}

export function resolveDateRange(
  preset: DatePreset,
  customStart?: string,
  customEnd?: string,
  reference = new Date(),
  weekStartDay: WeekStartDay = 1,
): DateRange {
  const end = endOfDay(reference)
  if (preset === 'last7') {
    return {
      start: startOfDay(subDays(reference, 6)),
      end,
      inclusive: true,
      label: 'last7',
    }
  }
  if (preset === 'last30') {
    return {
      start: startOfDay(subDays(reference, 29)),
      end,
      inclusive: true,
      label: 'last30',
    }
  }
  if (preset === 'thisWeek') {
    const weekStartsOn = weekStartDay === 0 ? 0 : 1
    return {
      start: startOfDay(startOfWeek(reference, { weekStartsOn })),
      end,
      inclusive: true,
      label: 'thisWeek',
    }
  }
  if (preset === 'thisMonth') {
    return {
      start: startOfDay(startOfMonth(reference)),
      end,
      inclusive: true,
      label: 'thisMonth',
    }
  }
  const start = customStart ? startOfDay(parseISO(customStart)) : startOfDay(subDays(reference, 6))
  const customEndDate = customEnd ? endOfDay(parseISO(customEnd)) : end
  return {
    start,
    end: customEndDate,
    inclusive: true,
    label: 'custom',
  }
}

export function previousEquivalentRange(range: DateRange): DateRange {
  const durationMs = range.end.getTime() - range.start.getTime()
  const previousEnd = endOfDay(subDays(range.start, 1))
  const previousStart = startOfDay(new Date(previousEnd.getTime() - durationMs))
  return {
    start: previousStart,
    end: previousEnd,
    inclusive: true,
    label: `previous:${range.label}`,
  }
}

export function isIsoInRange(iso: string | undefined, range: DateRange): boolean {
  if (!iso) return false
  try {
    return isWithinInterval(parseISO(iso), { start: range.start, end: range.end })
  } catch {
    return false
  }
}

export function filterPosts(
  posts: Post[],
  filters: AnalyticsFilters,
  options?: { publishedInRange?: DateRange; scheduledInRange?: DateRange; publishedOnly?: boolean },
): Post[] {
  return posts.filter((post) => {
    if (post.deletedAt) return false
    if (options?.publishedOnly && post.status !== 'published') return false
    if (filters.platform !== 'all' && post.platform !== filters.platform) return false
    if (filters.contentType !== 'all' && post.contentType !== filters.contentType) return false
    if (filters.creatorId === 'unassigned' && post.creatorId) return false
    if (
      filters.creatorId !== 'all' &&
      filters.creatorId !== 'unassigned' &&
      post.creatorId !== filters.creatorId
    ) {
      return false
    }
    if (filters.campaignId === 'unassigned' && post.campaignId) return false
    if (
      filters.campaignId !== 'all' &&
      filters.campaignId !== 'unassigned' &&
      post.campaignId !== filters.campaignId
    ) {
      return false
    }
    if (options?.publishedInRange && !isIsoInRange(post.publishedAt, options.publishedInRange)) {
      return false
    }
    if (options?.scheduledInRange && !isIsoInRange(post.scheduledAt, options.scheduledInRange)) {
      return false
    }
    return true
  })
}

export function indexSnapshotsByPost(snapshots: MetricSnapshot[]): Map<string, MetricSnapshot[]> {
  const map = new Map<string, MetricSnapshot[]>()
  for (const snapshot of snapshots) {
    const list = map.get(snapshot.postId) ?? []
    list.push(snapshot)
    map.set(snapshot.postId, list)
  }
  return map
}

/** Prefer stored engagements; otherwise sum known components and mark partial. */
export function resolveEngagements(
  snapshots: MetricSnapshot[],
): { value: number | null; partial: boolean } {
  const stored = latestMetricValue(snapshots, 'engagements')
  if (stored !== null) {
    return { value: stored, partial: false }
  }

  const components: MetricKey[] = ['likes', 'comments', 'shares', 'saves']
  let total = 0
  let saw = false
  let missing = false
  for (const key of components) {
    const value = latestMetricValue(snapshots, key)
    if (value === null) {
      missing = true
      continue
    }
    total += value
    saw = true
  }
  if (!saw) return { value: null, partial: true }
  return { value: total, partial: missing }
}

function sumMetric(
  posts: Post[],
  snapshotsByPost: Map<string, MetricSnapshot[]>,
  metricKey: MetricKey,
): number | null {
  let total = 0
  let saw = false
  for (const post of posts) {
    const value = latestMetricValue(snapshotsByPost.get(post.id) ?? [], metricKey)
    if (value === null) continue
    total += value
    saw = true
  }
  return saw ? total : null
}

function sumEngagements(
  posts: Post[],
  snapshotsByPost: Map<string, MetricSnapshot[]>,
): { value: number | null; partial: boolean } {
  let total = 0
  let saw = false
  let partial = false
  for (const post of posts) {
    const resolved = resolveEngagements(snapshotsByPost.get(post.id) ?? [])
    if (resolved.value === null) {
      partial = true
      continue
    }
    total += resolved.value
    saw = true
    if (resolved.partial) partial = true
  }
  return { value: saw ? total : null, partial }
}

export function computeTargetAchievement(
  posts: Post[],
  snapshotsByPost: Map<string, MetricSnapshot[]>,
): number | null {
  let targetSum = 0
  let actualSum = 0
  let sawPair = false
  for (const post of posts) {
    if (!post.targetMetricKey || post.targetMetricValue === undefined || post.targetMetricValue === 0) {
      continue
    }
    const actual = latestMetricValue(snapshotsByPost.get(post.id) ?? [], post.targetMetricKey)
    if (actual === null) continue
    targetSum += post.targetMetricValue
    actualSum += actual
    sawPair = true
  }
  if (!sawPair || targetSum <= 0) return null
  return (actualSum / targetSum) * 100
}

export function computeMetricTotals(
  publishedPosts: Post[],
  plannedPosts: Post[],
  snapshotsByPost: Map<string, MetricSnapshot[]>,
): MetricTotals {
  const views = sumMetric(publishedPosts, snapshotsByPost, 'views')
  const reach = sumMetric(publishedPosts, snapshotsByPost, 'reach')
  const impressions = sumMetric(publishedPosts, snapshotsByPost, 'impressions')
  const likes = sumMetric(publishedPosts, snapshotsByPost, 'likes')
  const comments = sumMetric(publishedPosts, snapshotsByPost, 'comments')
  const shares = sumMetric(publishedPosts, snapshotsByPost, 'shares')
  const saves = sumMetric(publishedPosts, snapshotsByPost, 'saves')
  const engagements = sumEngagements(publishedPosts, snapshotsByPost)

  const weightedEngagementRateByReach =
    reach !== null && reach > 0 && engagements.value !== null
      ? (engagements.value / reach) * 100
      : null
  const weightedEngagementRateByViews =
    views !== null && views > 0 && engagements.value !== null
      ? (engagements.value / views) * 100
      : null
  const averageViewsPerPost =
    publishedPosts.length > 0 && views !== null ? views / publishedPosts.length : null

  return {
    views,
    reach,
    impressions,
    likes,
    comments,
    shares,
    saves,
    engagements: engagements.value,
    engagementsPartial: engagements.partial,
    weightedEngagementRateByReach,
    weightedEngagementRateByViews,
    averageViewsPerPost,
    targetAchievement: computeTargetAchievement(publishedPosts, snapshotsByPost),
    publishedCount: publishedPosts.length,
    plannedCount: plannedPosts.length,
  }
}

export function comparePeriods(
  current: number | null,
  previous: number | null,
): PeriodComparison {
  if (current === null || previous === null) {
    return { current, previous, delta: null, deltaPercent: null }
  }
  const delta = current - previous
  if (previous === 0) {
    return { current, previous, delta, deltaPercent: null }
  }
  return {
    current,
    previous,
    delta,
    deltaPercent: (delta / previous) * 100,
  }
}

export function computeCoverage(
  publishedPosts: Post[],
  snapshotsByPost: Map<string, MetricSnapshot[]>,
  range: DateRange,
): CoverageStats {
  const eligible = publishedPosts.length
  let withViews = 0
  let withReach = 0
  let withImpressions = 0
  let withEngagementComponents = 0
  let withAnySnapshotInPeriod = 0

  for (const post of publishedPosts) {
    const snaps = snapshotsByPost.get(post.id) ?? []
    if (latestMetricValue(snaps, 'views') !== null) withViews += 1
    if (latestMetricValue(snaps, 'reach') !== null) withReach += 1
    if (latestMetricValue(snaps, 'impressions') !== null) withImpressions += 1
    const engagement = resolveEngagements(snaps)
    if (engagement.value !== null) withEngagementComponents += 1
    if (snaps.some((snap) => isIsoInRange(snap.capturedAt, range))) {
      withAnySnapshotInPeriod += 1
    }
  }

  return {
    eligiblePublished: eligible,
    withViews,
    withReach,
    withImpressions,
    withEngagementComponents,
    withAnySnapshotInPeriod,
    pctViews: pct(withViews, eligible),
    pctReach: pct(withReach, eligible),
    pctImpressions: pct(withImpressions, eligible),
    pctEngagementComponents: pct(withEngagementComponents, eligible),
    pctAnySnapshot: pct(withAnySnapshotInPeriod, eligible),
  }
}

function buildGroupRow(
  key: string,
  label: string,
  posts: Post[],
  snapshotsByPost: Map<string, MetricSnapshot[]>,
): GroupMetricRow {
  const totals = computeMetricTotals(posts, [], snapshotsByPost)
  return {
    key,
    label,
    publishedCount: totals.publishedCount,
    views: totals.views,
    reach: totals.reach,
    impressions: totals.impressions,
    engagements: totals.engagements,
    engagementsPartial: totals.engagementsPartial,
    weightedEngagementRateByReach: totals.weightedEngagementRateByReach,
  }
}

export function groupByPlatform(
  posts: Post[],
  snapshotsByPost: Map<string, MetricSnapshot[]>,
): GroupMetricRow[] {
  const groups = new Map<Platform, Post[]>()
  for (const post of posts) {
    const list = groups.get(post.platform) ?? []
    list.push(post)
    groups.set(post.platform, list)
  }
  return [...groups.entries()]
    .map(([platform, groupPosts]) => buildGroupRow(platform, platform, groupPosts, snapshotsByPost))
    .sort((a, b) => (b.views ?? -1) - (a.views ?? -1))
}

export function groupByContentType(
  posts: Post[],
  snapshotsByPost: Map<string, MetricSnapshot[]>,
): GroupMetricRow[] {
  const groups = new Map<ContentType, Post[]>()
  for (const post of posts) {
    const list = groups.get(post.contentType) ?? []
    list.push(post)
    groups.set(post.contentType, list)
  }
  return [...groups.entries()]
    .map(([type, groupPosts]) => buildGroupRow(type, type, groupPosts, snapshotsByPost))
    .sort((a, b) => (b.views ?? -1) - (a.views ?? -1))
}

export function groupByCampaign(
  posts: Post[],
  snapshotsByPost: Map<string, MetricSnapshot[]>,
  campaigns: Campaign[],
  unassignedLabel: string,
): GroupMetricRow[] {
  const nameById = new Map(campaigns.map((campaign) => [campaign.id, campaign.name]))
  const groups = new Map<string, Post[]>()
  for (const post of posts) {
    const key = post.campaignId ?? 'unassigned'
    const list = groups.get(key) ?? []
    list.push(post)
    groups.set(key, list)
  }
  return [...groups.entries()]
    .map(([key, groupPosts]) =>
      buildGroupRow(
        key,
        key === 'unassigned' ? unassignedLabel : (nameById.get(key) ?? key),
        groupPosts,
        snapshotsByPost,
      ),
    )
    .sort((a, b) => (b.views ?? -1) - (a.views ?? -1))
}

export function buildTrendSeries(
  posts: Post[],
  snapshotsByPost: Map<string, MetricSnapshot[]>,
  range: DateRange,
  granularity: TrendGranularity,
  weekStartDay: WeekStartDay = 1,
): TrendPoint[] {
  const weekStartsOn = weekStartDay === 0 ? 0 : 1
  const buckets =
    granularity === 'day'
      ? eachDayOfInterval({ start: range.start, end: range.end })
      : granularity === 'week'
        ? eachWeekOfInterval({ start: range.start, end: range.end }, { weekStartsOn })
        : eachMonthOfInterval({ start: range.start, end: range.end })

  return buckets.map((bucketStart) => {
    let bucketEnd: Date
    let key: string
    let label: string
    if (granularity === 'day') {
      bucketEnd = endOfDay(bucketStart)
      key = format(bucketStart, 'yyyy-MM-dd')
      label = format(bucketStart, 'MM-dd')
    } else if (granularity === 'week') {
      bucketEnd = endOfDay(addDays(bucketStart, 6))
      key = format(bucketStart, 'yyyy-MM-dd')
      label = format(bucketStart, 'MM-dd')
    } else {
      bucketEnd = endOfMonth(bucketStart)
      key = format(bucketStart, 'yyyy-MM')
      label = format(bucketStart, 'yyyy-MM')
    }

    const bucketRange: DateRange = {
      start: startOfDay(bucketStart),
      end: bucketEnd.getTime() > range.end.getTime() ? range.end : bucketEnd,
      inclusive: true,
      label: key,
    }
    const bucketPosts = posts.filter((post) => isIsoInRange(post.publishedAt, bucketRange))
    const totals = computeMetricTotals(bucketPosts, [], snapshotsByPost)
    return {
      key,
      label,
      publishedCount: totals.publishedCount,
      views: totals.views,
      reach: totals.reach,
      engagements: totals.engagements,
    }
  })
}

export function rankCreators(
  posts: Post[],
  snapshotsByPost: Map<string, MetricSnapshot[]>,
  creators: Creator[],
  options: {
    unassignedLabel: string
    minPublishedCount: number
    sortBy:
      | 'publishedCount'
      | 'views'
      | 'reach'
      | 'engagements'
      | 'weightedEngagementRateByReach'
      | 'averageViewsPerPost'
      | 'targetAchievement'
    sortDesc?: boolean
  },
): CreatorRankRow[] {
  const nameById = new Map(creators.map((creator) => [creator.id, creator.name]))
  const groups = new Map<string | null, Post[]>()
  for (const post of posts) {
    const key = post.creatorId ?? null
    const list = groups.get(key) ?? []
    list.push(post)
    groups.set(key, list)
  }

  const rows: CreatorRankRow[] = [...groups.entries()].map(([creatorId, groupPosts]) => {
    const totals = computeMetricTotals(groupPosts, [], snapshotsByPost)
    const lastPublishedAt =
      groupPosts
        .map((post) => post.publishedAt)
        .filter((value): value is string => Boolean(value))
        .sort()
        .at(-1) ?? null
    return {
      creatorId,
      creatorName:
        creatorId === null ? options.unassignedLabel : (nameById.get(creatorId) ?? creatorId),
      publishedCount: totals.publishedCount,
      views: totals.views,
      reach: totals.reach,
      engagements: totals.engagements,
      weightedEngagementRateByReach: totals.weightedEngagementRateByReach,
      averageViewsPerPost: totals.averageViewsPerPost,
      targetAchievement: totals.targetAchievement,
      lastPublishedAt,
    }
  })

  const filtered = rows.filter((row) => row.publishedCount >= options.minPublishedCount)
  const desc = options.sortDesc !== false
  filtered.sort((a, b) => {
    const av = a[options.sortBy]
    const bv = b[options.sortBy]
    const aNum = typeof av === 'number' ? av : Number.NEGATIVE_INFINITY
    const bNum = typeof bv === 'number' ? bv : Number.NEGATIVE_INFINITY
    return desc ? bNum - aNum : aNum - bNum
  })
  return filtered
}

export function topPostsByMetric(
  posts: Post[],
  snapshotsByPost: Map<string, MetricSnapshot[]>,
  metricKey: MetricKey,
  limit = 5,
): TopPostRow[] {
  return posts
    .map((post) => ({
      postId: post.id,
      title: post.title,
      platform: post.platform,
      publishedAt: post.publishedAt,
      metricKey,
      metricValue: latestMetricValue(snapshotsByPost.get(post.id) ?? [], metricKey),
    }))
    .filter((row) => row.metricValue !== null)
    .sort((a, b) => (b.metricValue ?? 0) - (a.metricValue ?? 0))
    .slice(0, limit)
}

export function upcomingSchedule(posts: Post[], reference = new Date(), days = 7): Post[] {
  const range: DateRange = {
    start: startOfDay(reference),
    end: endOfDay(addDays(reference, days)),
    inclusive: true,
    label: 'upcoming',
  }
  return posts
    .filter(
      (post) =>
        !post.deletedAt &&
        (post.status === 'planned' || post.status === 'scheduled') &&
        isIsoInRange(post.scheduledAt, range),
    )
    .sort((a, b) => (a.scheduledAt ?? '').localeCompare(b.scheduledAt ?? ''))
}

export function needsAttentionPosts(posts: Post[]): Post[] {
  return posts.filter((post) => !post.deletedAt && needsAttention(post))
}

export function sumNullableMetrics(
  left: number | null,
  right: number | null,
): number | null {
  return addNullable(left, right)
}
