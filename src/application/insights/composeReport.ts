import { formatISO } from 'date-fns'

import type { InsightInput } from '@/domain/insights/localRuleInsights'
import { generateLocalRuleInsights } from '@/domain/insights/localRuleInsights'
import { fillTemplate } from '@/domain/insights/copy'
import type {
  Insight,
  InsightThresholds,
  ReportDocument,
  ReportKind,
  ReportSection,
} from '@/domain/insights/types'
import { DEFAULT_INSIGHT_THRESHOLDS } from '@/domain/insights/types'

export interface ReportLocale {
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
    impressions: string
    engagements: string
    rate: string
    target: string
    posts: string
    contents: string
    name: string
    coverage: string
    value: string
  }
  titles: {
    weekly: string
    monthly: string
    custom: string
  }
  cover: {
    workspace: string
    period: string
    generated: string
    filters: string
  }
  publishing: {
    plannedContents: string
    publishedContents: string
    plannedPosts: string
    publishedPosts: string
  }
  actions: {
    empty: string
    draftNote: string
  }
  appendix: {
    coverageNote: string
    provider: string
    thresholds: string
    definitions: string
    crossPlatform: string
  }
}

export interface ComposeReportInput extends InsightInput {
  kind: ReportKind
  brandName: string
  workspaceName: string
  filtersSummary: string
  reportTitle?: string
  insights?: Insight[]
  thresholds?: Partial<InsightThresholds>
  generatedAt?: Date
  locale?: Partial<ReportLocale> & {
    sectionTitles?: Partial<ReportLocale['sectionTitles']>
    labels?: Partial<ReportLocale['labels']>
    titles?: Partial<ReportLocale['titles']>
    cover?: Partial<ReportLocale['cover']>
    publishing?: Partial<ReportLocale['publishing']>
    actions?: Partial<ReportLocale['actions']>
    appendix?: Partial<ReportLocale['appendix']>
  }
}

const defaultLocale: ReportLocale = {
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
    impressions: 'Impressions',
    engagements: 'Engagements',
    rate: 'Weighted rate (reach)',
    target: 'Target achievement',
    posts: 'Platform posts',
    contents: 'Content units',
    name: 'Name',
    coverage: 'Coverage',
    value: 'Value',
  },
  titles: {
    weekly: 'Weekly performance report',
    monthly: 'Monthly performance report',
    custom: 'Custom range performance report',
  },
  cover: {
    workspace: 'Workspace: {name}',
    period: 'Period: {start} → {end} ({label})',
    generated: 'Generated: {timestamp}',
    filters: 'Filters: {filters}',
  },
  publishing: {
    plannedContents: 'Planned content units: {count}',
    publishedContents: 'Published content units: {count}',
    plannedPosts: 'Planned platform posts: {count}',
    publishedPosts: 'Published platform posts: {count}',
  },
  actions: {
    empty: 'No automated recommendations for the current thresholds and sample.',
    draftNote: 'These recommendations are drafts. Confirm before changing content records.',
  },
  appendix: {
    coverageNote:
      'Views coverage {views}; reach coverage {reach}; impressions coverage {impressions}; eligible published posts {eligible}.',
    provider: 'Insight provider: local-rules-v1',
    thresholds:
      'Thresholds: planRatio≥{planRatio}, highPerformer≥{highPerformer}× median, lowEngagement≤{lowEngagement}× median, target≥{target}%, coverage≥{coverage}%, minSample={minSample}',
    definitions: 'Views / Reach / Impressions remain distinct; null ≠ 0.',
    crossPlatform:
      'Cross-platform totals are sums of platform-reported values, not unique people.',
  },
}

function resolveLocale(partial?: ComposeReportInput['locale']): ReportLocale {
  return {
    sectionTitles: { ...defaultLocale.sectionTitles, ...partial?.sectionTitles },
    labels: { ...defaultLocale.labels, ...partial?.labels },
    titles: { ...defaultLocale.titles, ...partial?.titles },
    cover: { ...defaultLocale.cover, ...partial?.cover },
    publishing: { ...defaultLocale.publishing, ...partial?.publishing },
    actions: { ...defaultLocale.actions, ...partial?.actions },
    appendix: { ...defaultLocale.appendix, ...partial?.appendix },
  }
}

function titleForKind(kind: ReportKind, titles: ReportLocale['titles'], custom?: string): string {
  if (custom) return custom
  if (kind === 'weekly') return titles.weekly
  if (kind === 'monthly') return titles.monthly
  return titles.custom
}

export function composeReport(input: ComposeReportInput): ReportDocument {
  const locale = resolveLocale(input.locale)
  const thresholds = { ...DEFAULT_INSIGHT_THRESHOLDS, ...input.thresholds }
  const insights =
    input.insights ??
    generateLocalRuleInsights({
      ...input,
      thresholds,
    })
  const generatedAt = (input.generatedAt ?? new Date()).toISOString()
  const periodLabel = input.labels?.period ?? input.range.label
  const reportTitle = titleForKind(input.kind, locale.titles, input.reportTitle)

  const coverageNote = fillTemplate(locale.appendix.coverageNote, {
    views:
      input.coverage.pctViews === null ? '—' : `${Math.round(input.coverage.pctViews)}%`,
    reach:
      input.coverage.pctReach === null ? '—' : `${Math.round(input.coverage.pctReach)}%`,
    impressions:
      input.coverage.pctImpressions === null
        ? '—'
        : `${Math.round(input.coverage.pctImpressions)}%`,
    eligible: input.coverage.eligiblePublished,
  })

  const sections: ReportSection[] = [
    {
      id: 'cover',
      title: locale.sectionTitles.cover,
      body: `${input.brandName} · ${reportTitle}`,
      bullets: [
        fillTemplate(locale.cover.workspace, { name: input.workspaceName }),
        fillTemplate(locale.cover.period, {
          start: formatISO(input.range.start, { representation: 'date' }),
          end: formatISO(input.range.end, { representation: 'date' }),
          label: periodLabel,
        }),
        fillTemplate(locale.cover.generated, { timestamp: generatedAt }),
        fillTemplate(locale.cover.filters, { filters: input.filtersSummary }),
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
        headers: [locale.labels.name, locale.labels.value],
        rows: [
          [locale.labels.contents, input.totals.contentCount],
          [locale.labels.posts, input.totals.publishedCount],
          [locale.labels.views, input.totals.views ?? '—'],
          [locale.labels.reach, input.totals.reach ?? '—'],
          [locale.labels.impressions, input.totals.impressions ?? '—'],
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
          locale.labels.impressions,
          locale.labels.rate,
        ],
        rows: input.platformRows.map((row) => [
          row.label,
          row.publishedCount,
          row.views ?? '—',
          row.reach ?? '—',
          row.impressions ?? '—',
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
        fillTemplate(locale.publishing.plannedContents, {
          count: input.totals.plannedContentCount,
        }),
        fillTemplate(locale.publishing.publishedContents, {
          count: input.totals.contentCount,
        }),
        fillTemplate(locale.publishing.plannedPosts, { count: input.totals.plannedCount }),
        fillTemplate(locale.publishing.publishedPosts, {
          count: input.totals.publishedCount,
        }),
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
          ? locale.actions.empty
          : locale.actions.draftNote,
    },
    {
      id: 'appendix',
      title: locale.sectionTitles.appendix,
      bullets: [
        coverageNote,
        locale.appendix.provider,
        fillTemplate(locale.appendix.thresholds, {
          planRatio: thresholds.publishingPlanRatioMin,
          highPerformer: thresholds.highPerformerMultiplier,
          lowEngagement: thresholds.lowEngagementRatio,
          target: thresholds.targetAchievementMin,
          coverage: thresholds.coverageMinPct,
          minSample: thresholds.minSampleSize,
        }),
        locale.appendix.definitions,
        locale.appendix.crossPlatform,
      ],
    },
  ]

  return {
    kind: input.kind,
    title: reportTitle,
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
