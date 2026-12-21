import { isWithinInterval, parseISO } from 'date-fns'

import type { Campaign, Creator, MetricSnapshot, Post } from '@/domain/entities'
import type {
  ContentType,
  MetricKey,
  Platform,
  WeekStartDay,
} from '@/domain/enums'
import { latestMetricValue, targetsOfPost } from '@/domain/metrics/progress'
import { needsAttention } from '@/domain/rules/week'
import {
  addZonedCalendarDays,
  eachZonedDay,
  eachZonedMonth,
  eachZonedWeek,
  endOfZonedDay,
  endOfZonedMonth,
  formatZoned,
  parseDateOnlyInZone,
  resolveTimeZone,
  startOfZonedDay,
  startOfZonedMonth,
  startOfZonedWeek,
} from '@/domain/time/zoned'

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
  /** Average views using unique content units (contentGroupId) as denominator. */
  averageViewsPerContent: number | null
  targetAchievement: number | null
  /** Platform-level published post rows (one per platform). */
  publishedCount: number
  /** Unique content pieces after collapsing contentGroupId siblings. */
  contentCount: number
  plannedCount: number
  plannedContentCount: number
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
  contentCount: number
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
  /** Unique content units published in the bucket (content groups collapsed). */
  publishedCount: number
  platformPostCount: number
  views: number | null
  reach: number | null
  engagements: number | null
}

export interface CreatorRankRow {
  creatorId: string | null
  creatorName: string
  publishedCount: number
  contentCount: number
  views: number | null
  reach: number | null
  engagements: number | null
  weightedEngagementRateByReach: number | null
  averageViewsPerPost: number | null
  averageViewsPerContent: number | null
  targetAchievement: number | null
  lastPublishedAt: string | null
}

export interface TopPostRow {
  /** Content unit id: contentGroupId or post id. */
  id: string
  postId: string
  title: string
  platform: Platform
  platforms: Platform[]
  postIds: string[]
  publishedAt?: string
  metricKey: MetricKey
  metricValue: number | null
}

export interface ContentListItem {
  id: string
  title: string
  platforms: Platform[]
  status: Post['status']
  scheduledAt?: string
  publishedAt?: string
  postIds: string[]
}

export function contentUnitKey(post: Post): string {
  return post.contentGroupId ?? post.id
}

export function countContentUnits(posts: Post[]): number {
  return new Set(posts.map(contentUnitKey)).size
}

function sortPlatforms(platforms: Platform[]): Platform[] {
  const order = new Map(
    (['youtube', 'instagram', 'facebook', 'tiktok'] as Platform[]).map((platform, index) => [
      platform,
      index,
    ]),
  )
  return [...platforms].sort(
    (left, right) => (order.get(left) ?? 99) - (order.get(right) ?? 99),
  )
}

export function groupContentItems(posts: Post[]): ContentListItem[] {
  const groups = new Map<string, Post[]>()
  const order: string[] = []
  for (const post of posts) {
    const key = contentUnitKey(post)
    if (!groups.has(key)) {
      groups.set(key, [])
      order.push(key)
    }
    groups.get(key)!.push(post)
  }
  return order.map((id) => {
    const siblings = groups.get(id) ?? []
    const primary = siblings[0]!
    return {
      id,
      title: primary.title,
      platforms: sortPlatforms([...new Set(siblings.map((item) => item.platform))]),
      status: primary.status,
      scheduledAt: siblings
        .map((item) => item.scheduledAt)
        .filter((value): value is string => Boolean(value))
        .sort()[0],
      publishedAt: siblings
        .map((item) => item.publishedAt)
        .filter((value): value is string => Boolean(value))
        .sort()[0],
      postIds: siblings.map((item) => item.id),
    }
  })
}


function pct(numerator: number, denominator: number): number | null {
  if (denominator <= 0) return null
  return (numerator / denominator) * 100
}

function addNullable(a: number | null, b: number | null): number | null {
  if (a === null && b === null) return null
  return (a ?? 0) + (b ?? 0)
}

function parseRangeBound(value: string, timeZone: string, bound: 'start' | 'end'): Date {
  const dateOnly = parseDateOnlyInZone(value, timeZone)
  if (dateOnly) {
    return bound === 'start' ? dateOnly : endOfZonedDay(dateOnly, timeZone)
  }
  const parsed = parseISO(value)
  return bound === 'start' ? startOfZonedDay(parsed, timeZone) : endOfZonedDay(parsed, timeZone)
}

export function resolveDateRange(
  preset: DatePreset,
  customStart?: string,
  customEnd?: string,
  reference = new Date(),
  weekStartDay: WeekStartDay = 1,
  timeZone = 'UTC',
): DateRange {
  const zone = resolveTimeZone(timeZone)
  const end = endOfZonedDay(reference, zone)
  if (preset === 'last7') {
    return {
      start: startOfZonedDay(addZonedCalendarDays(reference, -6, zone), zone),
      end,
      inclusive: true,
      label: 'last7',
    }
  }
  if (preset === 'last30') {
    return {
      start: startOfZonedDay(addZonedCalendarDays(reference, -29, zone), zone),
      end,
      inclusive: true,
      label: 'last30',
    }
  }
  if (preset === 'thisWeek') {
    const weekStartsOn = weekStartDay === 0 ? 0 : 1
    return {
      start: startOfZonedWeek(reference, zone, weekStartsOn),
      end,
      inclusive: true,
      label: 'thisWeek',
    }
  }
  if (preset === 'thisMonth') {
    return {
      start: startOfZonedMonth(reference, zone),
      end,
      inclusive: true,
      label: 'thisMonth',
    }
  }
  const start = customStart
    ? parseRangeBound(customStart, zone, 'start')
    : startOfZonedDay(addZonedCalendarDays(reference, -6, zone), zone)
  const customEndDate = customEnd ? parseRangeBound(customEnd, zone, 'end') : end
  return {
    start,
    end: customEndDate,
    inclusive: true,
    label: 'custom',
  }
}

export function previousEquivalentRange(range: DateRange, timeZone = 'UTC'): DateRange {
  const zone = resolveTimeZone(timeZone)
  const durationMs = range.end.getTime() - range.start.getTime()
  const previousEnd = endOfZonedDay(addZonedCalendarDays(range.start, -1, zone), zone)
  const previousStart = startOfZonedDay(new Date(previousEnd.getTime() - durationMs), zone)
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
    const targets = targetsOfPost(post)
    if (targets.length === 0) continue
    const snaps = snapshotsByPost.get(post.id) ?? []
    for (const target of targets) {
      const actual = latestMetricValue(snaps, target.metricKey)
      if (actual === null) continue
      targetSum += target.metricValue
      actualSum += actual
      sawPair = true
    }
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
  const contentCount = countContentUnits(publishedPosts)
  const plannedContentCount = countContentUnits(plannedPosts)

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
  const averageViewsPerContent =
    contentCount > 0 && views !== null ? views / contentCount : null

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
    averageViewsPerContent,
    targetAchievement: computeTargetAchievement(publishedPosts, snapshotsByPost),
    publishedCount: publishedPosts.length,
    contentCount,
    plannedCount: plannedPosts.length,
    plannedContentCount,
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
    contentCount: totals.contentCount,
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
  timeZone = 'UTC',
): TrendPoint[] {
  const zone = resolveTimeZone(timeZone)
  const weekStartsOn = weekStartDay === 0 ? 0 : 1
  const buckets =
    granularity === 'day'
      ? eachZonedDay(range.start, range.end, zone)
      : granularity === 'week'
        ? eachZonedWeek(range.start, range.end, zone, weekStartsOn)
        : eachZonedMonth(range.start, range.end, zone)

  return buckets.map((bucketStart) => {
    let bucketEnd: Date
    let key: string
    let label: string
    if (granularity === 'day') {
      bucketEnd = endOfZonedDay(bucketStart, zone)
      key = formatZoned(bucketStart, zone, 'yyyy-MM-dd')
      label = formatZoned(bucketStart, zone, 'MM-dd')
    } else if (granularity === 'week') {
      bucketEnd = endOfZonedDay(addZonedCalendarDays(bucketStart, 6, zone), zone)
      key = formatZoned(bucketStart, zone, 'yyyy-MM-dd')
      label = formatZoned(bucketStart, zone, 'MM-dd')
    } else {
      bucketEnd = endOfZonedMonth(bucketStart, zone)
      key = formatZoned(bucketStart, zone, 'yyyy-MM')
      label = formatZoned(bucketStart, zone, 'yyyy-MM')
    }

    const bucketRange: DateRange = {
      start: startOfZonedDay(bucketStart, zone),
      end: bucketEnd.getTime() > range.end.getTime() ? range.end : bucketEnd,
      inclusive: true,
      label: key,
    }
    const bucketPosts = posts.filter((post) => isIsoInRange(post.publishedAt, bucketRange))
    const totals = computeMetricTotals(bucketPosts, [], snapshotsByPost)
    return {
      key,
      label,
      publishedCount: totals.contentCount,
      platformPostCount: totals.publishedCount,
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
      contentCount: totals.contentCount,
      views: totals.views,
      reach: totals.reach,
      engagements: totals.engagements,
      weightedEngagementRateByReach: totals.weightedEngagementRateByReach,
      averageViewsPerPost: totals.averageViewsPerPost,
      averageViewsPerContent: totals.averageViewsPerContent,
      targetAchievement: totals.targetAchievement,
      lastPublishedAt,
    }
  })

  const filtered = rows.filter((row) => row.contentCount >= options.minPublishedCount)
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
  const groups = new Map<string, Post[]>()
  for (const post of posts) {
    const key = contentUnitKey(post)
    const list = groups.get(key) ?? []
    list.push(post)
    groups.set(key, list)
  }

  const rows: TopPostRow[] = []
  for (const [id, siblings] of groups.entries()) {
    let metricValue: number | null = null
    for (const post of siblings) {
      const value = latestMetricValue(snapshotsByPost.get(post.id) ?? [], metricKey)
      if (value === null) continue
      metricValue = metricValue === null ? value : metricValue + value
    }
    if (metricValue === null) continue
    const platforms = sortPlatforms([...new Set(siblings.map((item) => item.platform))])
    const primary = siblings[0]!
    const publishedAt = siblings
      .map((item) => item.publishedAt)
      .filter((value): value is string => Boolean(value))
      .sort()[0]
    rows.push({
      id,
      postId: primary.id,
      title: primary.title,
      platform: platforms[0] ?? primary.platform,
      platforms,
      postIds: siblings.map((item) => item.id),
      publishedAt,
      metricKey,
      metricValue,
    })
  }

  return rows.sort((a, b) => (b.metricValue ?? 0) - (a.metricValue ?? 0)).slice(0, limit)
}

export function upcomingSchedule(
  posts: Post[],
  reference = new Date(),
  days = 7,
  timeZone = 'UTC',
): Post[] {
  const zone = resolveTimeZone(timeZone)
  const range: DateRange = {
    start: startOfZonedDay(reference, zone),
    end: endOfZonedDay(addZonedCalendarDays(reference, days, zone), zone),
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
