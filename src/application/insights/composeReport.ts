import { formatISO } from 'date-fns'

import type { InsightInput } from '@/domain/insights/localRuleInsights'
import { generateLocalRuleInsights } from '@/domain/insights/localRuleInsights'
import type {
  Insight,
  InsightThresholds,
  ReportDocument,
  ReportKind,
  ReportSection,
} from '@/domain/insights/types'
import { DEFAULT_INSIGHT_THRESHOLDS } from '@/domain/insights/types'

export interface ComposeReportInput extends InsightInput {
  kind: ReportKind
  brandName: string
  workspaceName: string
  filtersSummary: string
  reportTitle?: string
  insights?: Insight[]
  thresholds?: Partial<InsightThresholds>
  generatedAt?: Date
  locale?: {
    sectionTitles: {
      cover: string
      executive: string
      kpi: string
      platform: string
      content: string
      creator: string
      publishing: string
      learnings: string
      actions: string
      appendix: string
    }
    labels: {
      views: string
      reach: string
      engagements: string
      rate: string
      target: string
      posts: string
      contents: string
      name: string
      coverage: string
    }
  }
}

const defaultLocale: ComposeReportInput['locale'] = {
  sectionTitles: {
    cover: 'Cover',
    executive: 'Executive Summary',
    kpi: 'KPI Snapshot',
    platform: 'Platform Performance',
    content: 'Content Type & Top Posts',
    creator: 'Creator Performance',
    publishing: 'Publishing Plan Completion',
    learnings: 'Key Learnings',
    actions: 'Next Period Actions',
    appendix: 'Appendix',
  },
  labels: {
    views: 'Views',
    reach: 'Reach',
    engagements: 'Engagements',
    rate: 'Weighted rate (reach)',
    target: 'Target achievement',
    posts: 'Platform posts',
    contents: 'Content units',
    name: 'Name',
    coverage: 'Coverage',
  },
}

function titleForKind(kind: ReportKind, custom?: string): string {
  if (custom) return custom
  if (kind === 'weekly') return 'Weekly performance report'
  if (kind === 'monthly') return 'Monthly performance report'
  return 'Custom range performance report'
}

export function composeReport(input: ComposeReportInput): ReportDocument {
  const locale = {
    sectionTitles: { ...defaultLocale!.sectionTitles, ...input.locale?.sectionTitles },
    labels: { ...defaultLocale!.labels, ...input.locale?.labels },
  }
  const thresholds = { ...DEFAULT_INSIGHT_THRESHOLDS, ...input.thresholds }
  const insights =
    input.insights ??
    generateLocalRuleInsights({
      ...input,
      thresholds,
    })
  const generatedAt = (input.generatedAt ?? new Date()).toISOString()
  const periodLabel = input.labels?.period ?? input.range.label

  const coverageNote = `Views coverage ${
    input.coverage.pctViews === null ? '—' : `${Math.round(input.coverage.pctViews)}%`
  }; reach coverage ${
    input.coverage.pctReach === null ? '—' : `${Math.round(input.coverage.pctReach)}%`
  }; eligible published posts ${input.coverage.eligiblePublished}.`

  const sections: ReportSection[] = [
    {
      id: 'cover',
      title: locale.sectionTitles.cover,
      body: `${input.brandName} · ${titleForKind(input.kind, input.reportTitle)}`,
      bullets: [
        `Workspace: ${input.workspaceName}`,
        `Period: ${formatISO(input.range.start, { representation: 'date' })} → ${formatISO(input.range.end, { representation: 'date' })} (${periodLabel})`,
        `Generated: ${generatedAt}`,
        `Filters: ${input.filtersSummary}`,
      ],
    },
    {
      id: 'executive',
      title: locale.sectionTitles.executive,
      body: insights.find((item) => item.category === 'executive_summary')?.claim,
      insightIds: insights
        .filter((item) => item.category === 'executive_summary')
        .map((item) => item.id),
      bullets: insights
        .filter((item) => item.category === 'data_limitation')
        .map((item) => item.claim),
    },
    {
      id: 'kpi',
      title: locale.sectionTitles.kpi,
      table: {
        headers: [locale.labels.name, 'Value'],
        rows: [
          [locale.labels.contents, input.totals.contentCount],
          [locale.labels.posts, input.totals.publishedCount],
          [locale.labels.views, input.totals.views ?? '—'],
          [locale.labels.reach, input.totals.reach ?? '—'],
          [locale.labels.engagements, input.totals.engagements ?? '—'],
          [
            locale.labels.rate,
            input.totals.weightedEngagementRateByReach === null
              ? '—'
              : `${input.totals.weightedEngagementRateByReach.toFixed(1)}%`,
          ],
          [
            locale.labels.target,
            input.totals.targetAchievement === null
              ? '—'
              : `${input.totals.targetAchievement.toFixed(1)}%`,
          ],
        ],
      },
    },
    {
      id: 'platform',
      title: locale.sectionTitles.platform,
      table: {
        headers: [
          locale.labels.name,
          locale.labels.posts,
          locale.labels.views,
          locale.labels.reach,
          locale.labels.rate,
        ],
        rows: input.platformRows.map((row) => [
          row.label,
          row.publishedCount,
          row.views ?? '—',
          row.reach ?? '—',
          row.weightedEngagementRateByReach === null
            ? '—'
            : `${row.weightedEngagementRateByReach.toFixed(1)}%`,
        ]),
      },
      insightIds: insights.filter((item) => item.category === 'platform').map((item) => item.id),
    },
    {
      id: 'content',
      title: locale.sectionTitles.content,
      table: {
        headers: [locale.labels.name, locale.labels.contents, locale.labels.views],
        rows: [
          ...input.contentTypeRows.map((row) => [
            row.label,
            row.contentCount,
            row.views ?? '—',
          ]),
          ...input.topPosts.slice(0, 5).map((row) => [
            row.title,
            row.platforms.join(', '),
            row.metricValue ?? '—',
          ]),
        ],
      },
      insightIds: insights
        .filter((item) => item.category === 'what_worked' || item.category === 'underperformed')
        .map((item) => item.id),
    },
    {
      id: 'creator',
      title: locale.sectionTitles.creator,
      table: {
        headers: [
          locale.labels.name,
          locale.labels.contents,
          locale.labels.views,
          locale.labels.rate,
        ],
        rows: input.creatorRanks.slice(0, 8).map((row) => [
          row.creatorName,
          row.contentCount,
          row.views ?? '—',
          row.weightedEngagementRateByReach === null
            ? '—'
            : `${row.weightedEngagementRateByReach.toFixed(1)}%`,
        ]),
      },
      insightIds: insights.filter((item) => item.category === 'creator').map((item) => item.id),
    },
    {
      id: 'publishing',
      title: locale.sectionTitles.publishing,
      bullets: [
        `Planned content units: ${input.totals.plannedContentCount}`,
        `Published content units: ${input.totals.contentCount}`,
        `Planned platform posts: ${input.totals.plannedCount}`,
        `Published platform posts: ${input.totals.publishedCount}`,
      ],
      insightIds: insights
        .filter((item) => item.id === 'publishing-cadence')
        .map((item) => item.id),
    },
    {
      id: 'learnings',
      title: locale.sectionTitles.learnings,
      bullets: insights
        .filter(
          (item) =>
            item.category === 'what_worked' ||
            item.category === 'underperformed' ||
            item.category === 'platform' ||
            item.category === 'creator',
        )
        .map((item) => `${item.title}: ${item.claim}`),
    },
    {
      id: 'actions',
      title: locale.sectionTitles.actions,
      bullets: insights
        .filter((item) => item.category === 'recommendation')
        .map((item) => `${item.title}: ${item.claim}`),
      body:
        insights.filter((item) => item.category === 'recommendation').length === 0
          ? 'No automated recommendations for the current thresholds and sample.'
          : 'These recommendations are drafts. Confirm before changing content records.',
    },
    {
      id: 'appendix',
      title: locale.sectionTitles.appendix,
      bullets: [
        coverageNote,
        `Insight provider: local-rules-v1`,
        `Thresholds: planRatio≥${thresholds.publishingPlanRatioMin}, highPerformer≥${thresholds.highPerformerMultiplier}× median, lowEngagement≤${thresholds.lowEngagementRatio}× median, target≥${thresholds.targetAchievementMin}%, coverage≥${thresholds.coverageMinPct}%, minSample=${thresholds.minSampleSize}`,
        'Views / Reach / Impressions remain distinct; null ≠ 0.',
        'Cross-platform totals are sums of platform-reported values, not unique people.',
      ],
    },
  ]

  return {
    kind: input.kind,
    title: titleForKind(input.kind, input.reportTitle),
    brandName: input.brandName,
    workspaceName: input.workspaceName,
    generatedAt,
    period: {
      start: input.range.start.toISOString(),
      end: input.range.end.toISOString(),
      label: periodLabel,
    },
    filtersSummary: input.filtersSummary,
    coverageNote,
    insights,
    sections,
  }
}
