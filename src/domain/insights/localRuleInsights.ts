import type { Post } from '@/domain/entities'
import type { MetricKey, Platform } from '@/domain/enums'
import type {
  CoverageStats,
  CreatorRankRow,
  DateRange,
  GroupMetricRow,
  MetricTotals,
  TopPostRow,
} from '@/domain/metrics/aggregate'
import { latestMetricValue } from '@/domain/metrics/progress'
import type { MetricSnapshot } from '@/domain/entities'
import {
  DEFAULT_INSIGHT_THRESHOLDS,
  type Insight,
  type InsightThresholds,
} from '@/domain/insights/types'

export interface InsightInput {
  range: DateRange
  totals: MetricTotals
  coverage: CoverageStats
  platformRows: GroupMetricRow[]
  contentTypeRows: GroupMetricRow[]
  creatorRanks: CreatorRankRow[]
  topPosts: TopPostRow[]
  publishedPosts: Post[]
  plannedPosts: Post[]
  snapshotsByPost: Map<string, MetricSnapshot[]>
  thresholds?: Partial<InsightThresholds>
  labels?: {
    period?: string
  }
}

function median(values: number[]): number | null {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  if (sorted.length % 2 === 0) {
    return (sorted[mid - 1]! + sorted[mid]!) / 2
  }
  return sorted[mid]!
}

function periodIso(range: DateRange) {
  return {
    start: range.start.toISOString(),
    end: range.end.toISOString(),
  }
}

function confidenceFromSample(sampleSize: number, minSample: number): Insight['confidence'] {
  if (sampleSize >= minSample * 2) return 'high'
  if (sampleSize >= minSample) return 'medium'
  return 'low'
}

function postViews(
  post: Post,
  snapshotsByPost: Map<string, MetricSnapshot[]>,
): number | null {
  return latestMetricValue(snapshotsByPost.get(post.id) ?? [], 'views')
}

function engagementRateForPost(
  post: Post,
  snapshotsByPost: Map<string, MetricSnapshot[]>,
): number | null {
  const snaps = snapshotsByPost.get(post.id) ?? []
  const reach = latestMetricValue(snaps, 'reach')
  const engagements = latestMetricValue(snaps, 'engagements')
  if (reach === null || reach <= 0 || engagements === null) return null
  return (engagements / reach) * 100
}

/** Deterministic local rule insights. Never invents metrics or posts. */
export function generateLocalRuleInsights(input: InsightInput): Insight[] {
  const thresholds: InsightThresholds = {
    ...DEFAULT_INSIGHT_THRESHOLDS,
    ...input.thresholds,
  }
  const period = periodIso(input.range)
  const periodLabel = input.labels?.period ?? input.range.label
  const insights: Insight[] = []
  const published = input.publishedPosts
  const sample = published.length

  // 1) Executive summary (observation)
  insights.push({
    id: 'executive-summary',
    category: 'executive_summary',
    title: 'Executive summary',
    claim: `In ${periodLabel}, ${input.totals.contentCount} content unit(s) published across ${input.totals.publishedCount} platform post(s); views sum ${input.totals.views ?? '—'}, reach sum ${input.totals.reach ?? '—'}.`,
    evidence: [
      { label: 'contentCount', value: input.totals.contentCount, period: periodLabel },
      { label: 'publishedCount', value: input.totals.publishedCount, period: periodLabel },
      {
        label: 'views',
        value: input.totals.views ?? '—',
        metricKey: 'views',
        period: periodLabel,
      },
      {
        label: 'reach',
        value: input.totals.reach ?? '—',
        metricKey: 'reach',
        period: periodLabel,
      },
      {
        label: 'targetAchievement%',
        value: input.totals.targetAchievement ?? '—',
        period: periodLabel,
      },
    ],
    confidence: confidenceFromSample(sample, thresholds.minSampleSize),
    sampleSize: sample,
    period,
    caveat: 'Totals are sums of platform-reported values, not unique audience.',
  })

  // 2) Data coverage limitation
  if (
    input.coverage.eligiblePublished > 0 &&
    (input.coverage.pctViews === null || input.coverage.pctViews < thresholds.coverageMinPct)
  ) {
    insights.push({
      id: 'data-coverage',
      category: 'data_limitation',
      title: 'Low views coverage',
      claim: `Only ${input.coverage.pctViews === null ? '—' : `${Math.round(input.coverage.pctViews)}%`} of eligible published posts have views in this period (threshold ${thresholds.coverageMinPct}%).`,
      evidence: [
        { label: 'eligiblePublished', value: input.coverage.eligiblePublished },
        { label: 'withViews', value: input.coverage.withViews },
        {
          label: 'pctViews',
          value: input.coverage.pctViews ?? '—',
          metricKey: 'views',
          period: periodLabel,
        },
        { label: 'thresholdPct', value: thresholds.coverageMinPct },
      ],
      confidence: 'high',
      sampleSize: input.coverage.eligiblePublished,
      period,
      caveat: 'Missing values are treated as missing, not zero.',
    })
  }

  // 3) Publishing cadence vs plan
  const planned = input.totals.plannedContentCount
  const publishedContent = input.totals.contentCount
  if (planned > 0) {
    const ratio = publishedContent / planned
    if (ratio < thresholds.publishingPlanRatioMin) {
      insights.push({
        id: 'publishing-cadence',
        category: 'recommendation',
        title: 'Publishing behind plan',
        claim: `Published content units (${publishedContent}) are below ${Math.round(thresholds.publishingPlanRatioMin * 100)}% of planned content units (${planned}) for the period.`,
        evidence: [
          { label: 'publishedContentCount', value: publishedContent, period: periodLabel },
          { label: 'plannedContentCount', value: planned, period: periodLabel },
          { label: 'ratio', value: Number(ratio.toFixed(2)) },
          { label: 'threshold', value: thresholds.publishingPlanRatioMin },
        ],
        confidence: confidenceFromSample(planned, thresholds.minSampleSize),
        sampleSize: planned,
        period,
        caveat: 'Recommendation draft only — confirm before changing schedules.',
      })
    }
  }

  // 4) Target achievement risk
  if (
    input.totals.targetAchievement !== null &&
    input.totals.targetAchievement < thresholds.targetAchievementMin
  ) {
    insights.push({
      id: 'target-risk',
      category: 'recommendation',
      title: 'Target achievement below threshold',
      claim: `Weighted target achievement is ${input.totals.targetAchievement.toFixed(1)}% (threshold ${thresholds.targetAchievementMin}%).`,
      evidence: [
        {
          label: 'targetAchievement%',
          value: Number(input.totals.targetAchievement.toFixed(1)),
          period: periodLabel,
        },
        { label: 'threshold%', value: thresholds.targetAchievementMin },
      ],
      confidence: confidenceFromSample(sample, thresholds.minSampleSize),
      sampleSize: sample,
      period,
      caveat: 'Only posts with both target and actual values are included.',
    })
  }

  // 5) High performers vs platform median views
  const byPlatform = new Map<Platform, Post[]>()
  for (const post of published) {
    const list = byPlatform.get(post.platform) ?? []
    list.push(post)
    byPlatform.set(post.platform, list)
  }
  const highPerformers: Array<{ post: Post; views: number; median: number }> = []
  for (const [, posts] of byPlatform) {
    const viewValues = posts
      .map((post) => postViews(post, input.snapshotsByPost))
      .filter((value): value is number => value !== null)
    const med = median(viewValues)
    if (med === null || viewValues.length < thresholds.minSampleSize) continue
    for (const post of posts) {
      const views = postViews(post, input.snapshotsByPost)
      if (views === null) continue
      if (views >= med * thresholds.highPerformerMultiplier) {
        highPerformers.push({ post, views, median: med })
      }
    }
  }
  highPerformers.sort((a, b) => b.views - a.views)
  if (highPerformers.length > 0) {
    const top = highPerformers.slice(0, 3)
    insights.push({
      id: 'what-worked-high-views',
      category: 'what_worked',
      title: 'Above-median view performers',
      claim: `${top.length} post(s) exceeded platform-period median views by ≥${thresholds.highPerformerMultiplier}× (observation, not causal).`,
      evidence: top.map((item) => ({
        label: item.post.title,
        value: item.views,
        metricKey: 'views' as MetricKey,
        period: periodLabel,
        sourcePostIds: [item.post.id],
      })),
      confidence: confidenceFromSample(sample, thresholds.minSampleSize),
      sampleSize: sample,
      period,
      caveat: 'Compared within platform only; definitions of views differ by platform.',
    })
  }

  // 6) Underperformed engagement vs median
  const rates = published
    .map((post) => ({
      post,
      rate: engagementRateForPost(post, input.snapshotsByPost),
    }))
    .filter((item): item is { post: Post; rate: number } => item.rate !== null)
  const rateMedian = median(rates.map((item) => item.rate))
  if (rateMedian !== null && rates.length >= thresholds.minSampleSize) {
    const weak = rates
      .filter((item) => item.rate < rateMedian * thresholds.lowEngagementRatio)
      .sort((a, b) => a.rate - b.rate)
      .slice(0, 3)
    if (weak.length > 0) {
      insights.push({
        id: 'underperformed-engagement',
        category: 'underperformed',
        title: 'Below-median engagement rate',
        claim: `${weak.length} post(s) have engagement/reach below ${Math.round(thresholds.lowEngagementRatio * 100)}% of the period median (${rateMedian.toFixed(1)}%).`,
        evidence: [
          {
            label: 'medianEngagementRate%',
            value: Number(rateMedian.toFixed(1)),
            period: periodLabel,
          },
          ...weak.map((item) => ({
            label: item.post.title,
            value: Number(item.rate.toFixed(1)),
            period: periodLabel,
            sourcePostIds: [item.post.id],
          })),
        ],
        confidence: confidenceFromSample(rates.length, thresholds.minSampleSize),
        sampleSize: rates.length,
        period,
        caveat: 'Observation only — review creative/CTA before changing records.',
      })
    }
  }

  // 7) Platform highlight (top views platform)
  if (input.platformRows.length > 0) {
    const topPlatform = [...input.platformRows].sort(
      (a, b) => (b.views ?? -1) - (a.views ?? -1),
    )[0]!
    insights.push({
      id: 'platform-lead',
      category: 'platform',
      title: 'Leading platform by views sum',
      claim: `${topPlatform.label} leads this period with views sum ${topPlatform.views ?? '—'} across ${topPlatform.publishedCount} platform post(s).`,
      evidence: input.platformRows.slice(0, 4).map((row) => ({
        label: row.label,
        value: row.views ?? '—',
        metricKey: 'views' as MetricKey,
        period: periodLabel,
      })),
      confidence: confidenceFromSample(sample, thresholds.minSampleSize),
      sampleSize: sample,
      period,
      caveat: 'Cross-platform view sums are not comparable audience counts.',
    })
  }

  // 8) Creator highlight
  if (input.creatorRanks.length > 0) {
    const lead = input.creatorRanks[0]!
    insights.push({
      id: 'creator-lead',
      category: 'creator',
      title: 'Top-ranked creator in current sort',
      claim: `${lead.creatorName} ranks first with ${lead.contentCount} content unit(s) and views sum ${lead.views ?? '—'}.`,
      evidence: [
        { label: 'creator', value: lead.creatorName, period: periodLabel },
        { label: 'contentCount', value: lead.contentCount },
        { label: 'views', value: lead.views ?? '—', metricKey: 'views' },
        {
          label: 'weightedEngagementRateByReach%',
          value: lead.weightedEngagementRateByReach ?? '—',
        },
      ],
      confidence: confidenceFromSample(lead.publishedCount, thresholds.minSampleSize),
      sampleSize: lead.publishedCount,
      period,
    })
  }

  return insights
}
