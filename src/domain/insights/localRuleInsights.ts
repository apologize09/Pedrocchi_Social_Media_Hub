import type { MetricSnapshot, Post } from '@/domain/entities'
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
import {
  DEFAULT_INSIGHT_COPY,
  fillTemplate,
  type InsightCopy,
} from '@/domain/insights/copy'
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
  copy?: Partial<InsightCopy> & { evidence?: Partial<InsightCopy['evidence']> }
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

function resolveCopy(partial?: InsightInput['copy']): InsightCopy {
  return {
    ...DEFAULT_INSIGHT_COPY,
    ...partial,
    evidence: {
      ...DEFAULT_INSIGHT_COPY.evidence,
      ...partial?.evidence,
    },
  }
}

/** Deterministic local rule insights. Never invents metrics or posts. */
export function generateLocalRuleInsights(input: InsightInput): Insight[] {
  const thresholds: InsightThresholds = {
    ...DEFAULT_INSIGHT_THRESHOLDS,
    ...input.thresholds,
  }
  const copy = resolveCopy(input.copy)
  const period = periodIso(input.range)
  const periodLabel = input.labels?.period ?? input.range.label
  const insights: Insight[] = []
  const published = input.publishedPosts
  const sample = published.length

  insights.push({
    id: 'executive-summary',
    category: 'executive_summary',
    title: copy.executiveTitle,
    claim: fillTemplate(copy.executiveClaim, {
      period: periodLabel,
      contentCount: input.totals.contentCount,
      publishedCount: input.totals.publishedCount,
      views: input.totals.views,
      reach: input.totals.reach,
    }),
    evidence: [
      {
        label: copy.evidence.contentCount,
        value: input.totals.contentCount,
        period: periodLabel,
      },
      {
        label: copy.evidence.publishedCount,
        value: input.totals.publishedCount,
        period: periodLabel,
      },
      {
        label: copy.evidence.views,
        value: input.totals.views ?? '—',
        metricKey: 'views',
        period: periodLabel,
      },
      {
        label: copy.evidence.reach,
        value: input.totals.reach ?? '—',
        metricKey: 'reach',
        period: periodLabel,
      },
      {
        label: copy.evidence.targetAchievement,
        value: input.totals.targetAchievement ?? '—',
        period: periodLabel,
      },
    ],
    confidence: confidenceFromSample(sample, thresholds.minSampleSize),
    sampleSize: sample,
    period,
    caveat: copy.executiveCaveat,
  })

  if (
    input.coverage.eligiblePublished > 0 &&
    (input.coverage.pctViews === null || input.coverage.pctViews < thresholds.coverageMinPct)
  ) {
    insights.push({
      id: 'data-coverage',
      category: 'data_limitation',
      title: copy.coverageTitle,
      claim: fillTemplate(copy.coverageClaim, {
        pctViews:
          input.coverage.pctViews === null ? '—' : `${Math.round(input.coverage.pctViews)}%`,
        threshold: thresholds.coverageMinPct,
      }),
      evidence: [
        {
          label: copy.evidence.eligiblePublished,
          value: input.coverage.eligiblePublished,
        },
        { label: copy.evidence.withViews, value: input.coverage.withViews },
        {
          label: copy.evidence.pctViews,
          value: input.coverage.pctViews ?? '—',
          metricKey: 'views',
          period: periodLabel,
        },
        { label: copy.evidence.thresholdPct, value: thresholds.coverageMinPct },
      ],
      confidence: 'high',
      sampleSize: input.coverage.eligiblePublished,
      period,
      caveat: copy.coverageCaveat,
    })
  }

  const planned = input.totals.plannedContentCount
  const publishedContent = input.totals.contentCount
  if (planned > 0) {
    const ratio = publishedContent / planned
    if (ratio < thresholds.publishingPlanRatioMin) {
      insights.push({
        id: 'publishing-cadence',
        category: 'recommendation',
        title: copy.cadenceTitle,
        claim: fillTemplate(copy.cadenceClaim, {
          publishedContent,
          plannedContent: planned,
          thresholdPct: Math.round(thresholds.publishingPlanRatioMin * 100),
        }),
        evidence: [
          {
            label: copy.evidence.publishedContentCount,
            value: publishedContent,
            period: periodLabel,
          },
          {
            label: copy.evidence.plannedContentCount,
            value: planned,
            period: periodLabel,
          },
          { label: copy.evidence.ratio, value: Number(ratio.toFixed(2)) },
          { label: copy.evidence.threshold, value: thresholds.publishingPlanRatioMin },
        ],
        confidence: confidenceFromSample(planned, thresholds.minSampleSize),
        sampleSize: planned,
        period,
        caveat: copy.cadenceCaveat,
      })
    }
  }

  if (
    input.totals.targetAchievement !== null &&
    input.totals.targetAchievement < thresholds.targetAchievementMin
  ) {
    insights.push({
      id: 'target-risk',
      category: 'recommendation',
      title: copy.targetTitle,
      claim: fillTemplate(copy.targetClaim, {
        achievement: input.totals.targetAchievement.toFixed(1),
        threshold: thresholds.targetAchievementMin,
      }),
      evidence: [
        {
          label: copy.evidence.targetAchievement,
          value: Number(input.totals.targetAchievement.toFixed(1)),
          period: periodLabel,
        },
        { label: copy.evidence.thresholdPct, value: thresholds.targetAchievementMin },
      ],
      confidence: confidenceFromSample(sample, thresholds.minSampleSize),
      sampleSize: sample,
      period,
      caveat: copy.targetCaveat,
    })
  }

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
      title: copy.highViewsTitle,
      claim: fillTemplate(copy.highViewsClaim, {
        count: top.length,
        multiplier: thresholds.highPerformerMultiplier,
      }),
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
      caveat: copy.highViewsCaveat,
    })
  }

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
        title: copy.lowEngagementTitle,
        claim: fillTemplate(copy.lowEngagementClaim, {
          count: weak.length,
          thresholdPct: Math.round(thresholds.lowEngagementRatio * 100),
          median: rateMedian.toFixed(1),
        }),
        evidence: [
          {
            label: copy.evidence.medianEngagementRate,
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
        caveat: copy.lowEngagementCaveat,
      })
    }
  }

  if (input.platformRows.length > 0) {
    const topPlatform = [...input.platformRows].sort(
      (a, b) => (b.views ?? -1) - (a.views ?? -1),
    )[0]!
    insights.push({
      id: 'platform-lead',
      category: 'platform',
      title: copy.platformTitle,
      claim: fillTemplate(copy.platformClaim, {
        platform: topPlatform.label,
        views: topPlatform.views,
        posts: topPlatform.publishedCount,
      }),
      evidence: input.platformRows.slice(0, 4).map((row) => ({
        label: row.label,
        value: row.views ?? '—',
        metricKey: 'views' as MetricKey,
        period: periodLabel,
      })),
      confidence: confidenceFromSample(sample, thresholds.minSampleSize),
      sampleSize: sample,
      period,
      caveat: copy.platformCaveat,
    })
  }

  if (input.creatorRanks.length > 0) {
    const lead = input.creatorRanks[0]!
    insights.push({
      id: 'creator-lead',
      category: 'creator',
      title: copy.creatorTitle,
      claim: fillTemplate(copy.creatorClaim, {
        creator: lead.creatorName,
        contentCount: lead.contentCount,
        views: lead.views,
      }),
      evidence: [
        { label: copy.evidence.creator, value: lead.creatorName, period: periodLabel },
        { label: copy.evidence.contentCount, value: lead.contentCount },
        { label: copy.evidence.views, value: lead.views ?? '—', metricKey: 'views' },
        {
          label: copy.evidence.weightedEngagementRateByReach,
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
