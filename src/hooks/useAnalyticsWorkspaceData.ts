import { useCallback, useEffect, useMemo, useState } from 'react'

import { getLocalRepositories } from '@/app/services'
import { listAllPosts } from '@/application/posts/listAllPosts'
import type { Campaign, Creator, MetricSnapshot, Post } from '@/domain/entities'
import {
  buildTrendSeries,
  comparePeriods,
  computeCoverage,
  computeMetricTotals,
  filterPosts,
  groupByCampaign,
  groupByContentType,
  groupByPlatform,
  groupContentItems,
  indexSnapshotsByPost,
  needsAttentionPosts,
  previousEquivalentRange,
  rankCreators,
  resolveDateRange,
  topPostsByMetric,
  upcomingSchedule,
  type ContentListItem,
  type CreatorRankRow,
  type CoverageStats,
  type GroupMetricRow,
  type MetricTotals,
  type PeriodComparison,
  type TopPostRow,
  type TrendPoint,
} from '@/domain/metrics/aggregate'
import { resolveTimeZone } from '@/domain/time/zoned'
import { useWorkspaceBootstrap } from '@/hooks/useWorkspaceBootstrap'
import { useLocale } from '@/i18n/useLocale'
import { useAnalyticsFilterStore } from '@/stores/analyticsFilterStore'

interface AnalyticsWorkspaceData {
  status: 'loading' | 'ready' | 'error'
  error: string | null
  posts: Post[]
  creators: Creator[]
  campaigns: Campaign[]
  snapshots: MetricSnapshot[]
  workspaceId: string | null
  brandId: string | null
  weekStartDay: 0 | 1
  timezone: string
  rangeLabel: string
  publishedInRange: Post[]
  plannedInRange: Post[]
  currentTotals: MetricTotals
  previousTotals: MetricTotals
  comparisons: {
    publishedCount: PeriodComparison
    contentCount: PeriodComparison
    views: PeriodComparison
    reach: PeriodComparison
    impressions: PeriodComparison
    engagements: PeriodComparison
    weightedEngagementRateByReach: PeriodComparison
    targetAchievement: PeriodComparison
  }
  coverage: CoverageStats
  platformRows: GroupMetricRow[]
  contentTypeRows: GroupMetricRow[]
  campaignRows: GroupMetricRow[]
  trend: TrendPoint[]
  topPosts: TopPostRow[]
  creatorRanks: CreatorRankRow[]
  upcoming: ContentListItem[]
  attention: ContentListItem[]
  refresh: () => Promise<void>
}

export function useAnalyticsWorkspaceData(): AnalyticsWorkspaceData {
  const bootstrap = useWorkspaceBootstrap()
  const { t } = useLocale()
  const filters = useAnalyticsFilterStore()
  const [posts, setPosts] = useState<Post[]>([])
  const [creators, setCreators] = useState<Creator[]>([])
  const [campaigns, setCampaigns] = useState<Campaign[]>([])
  const [snapshots, setSnapshots] = useState<MetricSnapshot[]>([])
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadedKey, setLoadedKey] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    if (bootstrap.status !== 'ready' || !bootstrap.data) return
    setLoading(true)
    setError(null)
    try {
      const repos = getLocalRepositories()
      const { workspace, brand } = bootstrap.data
      const [postItems, creatorList, campaignList, snapshotList] = await Promise.all([
        listAllPosts(repos.posts, {
          workspaceId: workspace.id,
          brandId: brand.id,
        }),
        repos.creators.listByBrand(brand.id),
        repos.campaigns.listByBrand(brand.id),
        repos.metricSnapshots.listByBrand(brand.id),
      ])
      setPosts(postItems)
      setCreators(creatorList)
      setCampaigns(campaignList)
      setSnapshots(snapshotList)
      setLoadedKey(`${workspace.id}:${brand.id}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load analytics data')
    } finally {
      setLoading(false)
    }
  }, [bootstrap.data, bootstrap.status])

  const bootstrapKey =
    bootstrap.status === 'ready' && bootstrap.data
      ? `${bootstrap.data.workspace.id}:${bootstrap.data.brand.id}`
      : bootstrap.status

  useEffect(() => {
    if (bootstrap.status !== 'ready' || loadedKey === bootstrapKey) return
    // Bootstrap-driven IndexedDB load; setState happens asynchronously inside refresh.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional data bootstrap
    void refresh()
  }, [bootstrap.status, bootstrapKey, loadedKey, refresh])

  useEffect(() => {
    if (bootstrap.status === 'error') {
      queueMicrotask(() => {
        setLoading(false)
        setError(bootstrap.error)
      })
    }
  }, [bootstrap.error, bootstrap.status])

  const weekStartDay = (bootstrap.data?.workspace.weekStartDay ?? 1) as 0 | 1
  const timezone = resolveTimeZone(bootstrap.data?.workspace.timezone)

  const computed = useMemo(() => {
    const range = resolveDateRange(
      filters.preset,
      filters.customStart || undefined,
      filters.customEnd || undefined,
      new Date(),
      weekStartDay,
      timezone,
    )
    const previous = previousEquivalentRange(range, timezone)
    const analyticsFilters = {
      platform: filters.platform,
      contentType: filters.contentType,
      creatorId: filters.creatorId,
      campaignId: filters.campaignId,
    }
    const snapshotsByPost = indexSnapshotsByPost(snapshots)

    const publishedInRange = filterPosts(posts, analyticsFilters, {
      publishedOnly: true,
      publishedInRange: range,
    })
    const plannedInRange = filterPosts(posts, analyticsFilters, {
      scheduledInRange: range,
    }).filter((post) => post.status === 'planned' || post.status === 'scheduled')

    const previousPublished = filterPosts(posts, analyticsFilters, {
      publishedOnly: true,
      publishedInRange: previous,
    })
    const previousPlanned = filterPosts(posts, analyticsFilters, {
      scheduledInRange: previous,
    }).filter((post) => post.status === 'planned' || post.status === 'scheduled')

    const currentTotals = computeMetricTotals(publishedInRange, plannedInRange, snapshotsByPost)
    const previousTotals = computeMetricTotals(previousPublished, previousPlanned, snapshotsByPost)

    return {
      rangeLabel: range.label,
      publishedInRange,
      plannedInRange,
      currentTotals,
      previousTotals,
      comparisons: {
        publishedCount: comparePeriods(currentTotals.publishedCount, previousTotals.publishedCount),
        contentCount: comparePeriods(currentTotals.contentCount, previousTotals.contentCount),
        views: comparePeriods(currentTotals.views, previousTotals.views),
        reach: comparePeriods(currentTotals.reach, previousTotals.reach),
        impressions: comparePeriods(currentTotals.impressions, previousTotals.impressions),
        engagements: comparePeriods(currentTotals.engagements, previousTotals.engagements),
        weightedEngagementRateByReach: comparePeriods(
          currentTotals.weightedEngagementRateByReach,
          previousTotals.weightedEngagementRateByReach,
        ),
        targetAchievement: comparePeriods(
          currentTotals.targetAchievement,
          previousTotals.targetAchievement,
        ),
      },
      coverage: computeCoverage(publishedInRange, snapshotsByPost, range),
      platformRows: groupByPlatform(publishedInRange, snapshotsByPost),
      contentTypeRows: groupByContentType(publishedInRange, snapshotsByPost),
      campaignRows: groupByCampaign(
        publishedInRange,
        snapshotsByPost,
        campaigns,
        t.planner.unassigned,
      ),
      trend: buildTrendSeries(
        publishedInRange,
        snapshotsByPost,
        range,
        filters.granularity,
        weekStartDay,
        timezone,
      ),
      topPosts: topPostsByMetric(
        publishedInRange,
        snapshotsByPost,
        filters.metricKey,
        8,
      ),
      creatorRanks: rankCreators(publishedInRange, snapshotsByPost, creators, {
        unassignedLabel: t.planner.unassigned,
        minPublishedCount: filters.minPublishedCount,
        sortBy: filters.creatorSortBy,
      }),
      upcoming: groupContentItems(
        upcomingSchedule(filterPosts(posts, analyticsFilters), new Date(), 7, timezone),
      ),
      attention: groupContentItems(needsAttentionPosts(filterPosts(posts, analyticsFilters))),
    }
  }, [
    campaigns,
    creators,
    filters.campaignId,
    filters.contentType,
    filters.creatorId,
    filters.creatorSortBy,
    filters.customEnd,
    filters.customStart,
    filters.granularity,
    filters.metricKey,
    filters.minPublishedCount,
    filters.platform,
    filters.preset,
    posts,
    snapshots,
    t.planner.unassigned,
    timezone,
    weekStartDay,
  ])

  const status =
    bootstrap.status === 'error'
      ? 'error'
      : bootstrap.status === 'loading' || loading
        ? 'loading'
        : error
          ? 'error'
          : 'ready'

  return {
    status,
    error: error ?? bootstrap.error,
    posts,
    creators,
    campaigns,
    snapshots,
    workspaceId: bootstrap.data?.workspace.id ?? null,
    brandId: bootstrap.data?.brand.id ?? null,
    weekStartDay,
    timezone,
    refresh,
    ...computed,
  }
}
