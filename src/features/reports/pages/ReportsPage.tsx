import { useMemo, useState } from 'react'
import { formatISO } from 'date-fns'

import { composeReport } from '@/application/insights/composeReport'
import { createLocalInsightProvider } from '@/application/insights/localInsightProvider'
import { Button } from '@/components/ui/button'
import { generateLocalRuleInsights } from '@/domain/insights/localRuleInsights'
import {
  DEFAULT_INSIGHT_THRESHOLDS,
  type InsightThresholds,
  type ReportKind,
} from '@/domain/insights/types'
import { resolveDateRange, type DatePreset } from '@/domain/metrics/aggregate'
import { AnalyticsFilterBar } from '@/features/analytics/components/AnalyticsFilterBar'
import { InsightCard, ReportPreview } from '@/features/reports/components/ReportPreview'
import { useAnalyticsWorkspaceData } from '@/hooks/useAnalyticsWorkspaceData'
import { useWorkspaceBootstrap } from '@/hooks/useWorkspaceBootstrap'
import { printReportPdf } from '@/infrastructure/exporters/printReportPdf'
import { labelContentType, labelPlatform } from '@/i18n/enumLabels'
import { useLocale } from '@/i18n/useLocale'
import { useAnalyticsFilterStore } from '@/stores/analyticsFilterStore'

const insightProvider = createLocalInsightProvider()

export function ReportsPage() {
  const { t } = useLocale()
  const bootstrap = useWorkspaceBootstrap()
  const data = useAnalyticsWorkspaceData()
  const filters = useAnalyticsFilterStore()
  const [kind, setKind] = useState<ReportKind>('weekly')
  const [thresholds, setThresholds] = useState<InsightThresholds>(DEFAULT_INSIGHT_THRESHOLDS)

  const range = useMemo(
    () =>
      resolveDateRange(
        filters.preset,
        filters.customStart || undefined,
        filters.customEnd || undefined,
        new Date(),
        data.weekStartDay,
        data.timezone,
      ),
    [data.timezone, data.weekStartDay, filters.customEnd, filters.customStart, filters.preset],
  )

  const snapshotsByPost = useMemo(() => {
    const map = new Map<string, typeof data.snapshots>()
    for (const snapshot of data.snapshots) {
      const list = map.get(snapshot.postId) ?? []
      list.push(snapshot)
      map.set(snapshot.postId, list)
    }
    return map
  }, [data.snapshots])

  const platformRows = useMemo(
    () =>
      data.platformRows.map((row) => ({
        ...row,
        label: labelPlatform(t, row.key as Parameters<typeof labelPlatform>[1]),
      })),
    [data.platformRows, t],
  )

  const contentTypeRows = useMemo(
    () =>
      data.contentTypeRows.map((row) => ({
        ...row,
        label: labelContentType(t, row.key as Parameters<typeof labelContentType>[1]),
      })),
    [data.contentTypeRows, t],
  )

  const periodLabel = useMemo(() => {
    const presets = t.analytics.presets
    if (range.label in presets) {
      return presets[range.label as keyof typeof presets]
    }
    if (range.label.startsWith('previous:')) {
      const base = range.label.slice('previous:'.length)
      const baseLabel =
        base in presets ? presets[base as keyof typeof presets] : base
      return `${baseLabel} · prev`
    }
    return range.label
  }, [range.label, t])

  const filtersSummary = useMemo(() => {
    const platform =
      filters.platform === 'all' ? t.analytics.filters.all : labelPlatform(t, filters.platform)
    const contentType =
      filters.contentType === 'all'
        ? t.analytics.filters.all
        : labelContentType(t, filters.contentType)
    return [
      `${t.analytics.filters.period}=${periodLabel}`,
      `${t.analytics.filters.platform}=${platform}`,
      `${t.analytics.filters.contentType}=${contentType}`,
      `${t.analytics.filters.creator}=${filters.creatorId}`,
      `${t.analytics.filters.campaign}=${filters.campaignId}`,
    ].join(' · ')
  }, [
    filters.campaignId,
    filters.contentType,
    filters.creatorId,
    filters.platform,
    periodLabel,
    t,
  ])

  const report = useMemo(() => {
    if (data.status !== 'ready') return null
    const insightInput = {
      range,
      totals: data.currentTotals,
      coverage: data.coverage,
      platformRows,
      contentTypeRows,
      creatorRanks: data.creatorRanks,
      topPosts: data.topPosts,
      publishedPosts: data.publishedInRange,
      plannedPosts: data.plannedInRange,
      snapshotsByPost,
      thresholds,
      labels: { period: periodLabel },
      copy: t.reports.insightCopy,
    }
    // Same deterministic rules exposed by InsightProvider (local-rules-v1).
    const insights = generateLocalRuleInsights(insightInput)
    return composeReport({
      ...insightInput,
      kind,
      brandName: bootstrap.data?.brand.name ?? 'Pedrocchi',
      workspaceName: bootstrap.data?.workspace.name ?? 'Pedrocchi Local Workspace',
      filtersSummary,
      insights,
      locale: {
        sectionTitles: t.reports.sections,
        labels: {
          views: t.analytics.rank.views,
          reach: t.analytics.rank.reach,
          impressions: t.analytics.rank.impressions,
          engagements: t.analytics.rank.engagements,
          rate: t.analytics.rank.rate,
          target: t.analytics.rank.target,
          posts: t.analytics.rank.posts,
          contents: t.analytics.rank.contents,
          name: t.analytics.rank.name,
          coverage: t.reports.coverage,
          value: t.reports.value,
        },
        titles: t.reports.titles,
        cover: t.reports.cover,
        publishing: t.reports.publishing,
        actions: t.reports.actionsBody,
        appendix: t.reports.appendix,
      },
    })
  }, [
    bootstrap.data?.brand,
    bootstrap.data?.workspace,
    contentTypeRows,
    data,
    filtersSummary,
    kind,
    periodLabel,
    platformRows,
    range,
    snapshotsByPost,
    t,
    thresholds,
  ])

  function handleKindChange(next: ReportKind) {
    setKind(next)
    if (next === 'weekly') filters.setPreset('thisWeek' as DatePreset)
    if (next === 'monthly') filters.setPreset('thisMonth' as DatePreset)
    if (next === 'custom') filters.setPreset('custom' as DatePreset)
  }

  function updateThreshold<K extends keyof InsightThresholds>(key: K, value: number) {
    if (Number.isNaN(value)) return
    setThresholds((prev) => ({ ...prev, [key]: value }))
  }

  if (data.status === 'loading' || bootstrap.status === 'loading') {
    return <p className="text-sm text-muted-foreground">{t.loadingWorkspace}</p>
  }
  if (data.status === 'error') {
    return <p className="text-sm text-danger">{data.error}</p>
  }

  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3 print:hidden">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-foreground">
            {t.pages.reports.title}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">{t.pages.reports.description}</p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <Button
            onClick={() => printReportPdf({ title: report?.title ?? t.pages.reports.title })}
            disabled={!report}
          >
            {t.reports.exportPdf}
          </Button>
          <p className="max-w-xs text-right text-[11px] text-muted-foreground">
            {t.reports.exportHint}
          </p>
        </div>
      </header>

      <div className="space-y-3 print:hidden">
        <div className="flex flex-wrap items-center gap-2 rounded-[var(--radius)] border border-border bg-surface p-3 text-xs">
          <label className="flex items-center gap-1 text-muted-foreground">
            <span>{t.reports.kind}</span>
            <select
              className="rounded border border-border bg-background px-2 py-1 text-foreground"
              value={kind}
              onChange={(event) => handleKindChange(event.target.value as ReportKind)}
            >
              <option value="weekly">{t.reports.kinds.weekly}</option>
              <option value="monthly">{t.reports.kinds.monthly}</option>
              <option value="custom">{t.reports.kinds.custom}</option>
            </select>
          </label>
          <span className="text-muted-foreground">
            {t.reports.provider}: {t.reports.providerLocal} ({insightProvider.id})
          </span>
          <span className="text-muted-foreground">
            {formatISO(range.start, { representation: 'date' })} →{' '}
            {formatISO(range.end, { representation: 'date' })}
          </span>
        </div>

        <AnalyticsFilterBar creators={data.creators} campaigns={data.campaigns} />

        <details className="rounded-[var(--radius)] border border-border bg-surface p-3 text-xs">
          <summary className="cursor-pointer font-medium text-foreground">
            {t.reports.thresholds}
          </summary>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {(
              [
                ['publishingPlanRatioMin', thresholds.publishingPlanRatioMin, 0.05],
                ['highPerformerMultiplier', thresholds.highPerformerMultiplier, 0.1],
                ['lowEngagementRatio', thresholds.lowEngagementRatio, 0.05],
                ['targetAchievementMin', thresholds.targetAchievementMin, 1],
                ['coverageMinPct', thresholds.coverageMinPct, 1],
                ['minSampleSize', thresholds.minSampleSize, 1],
              ] as const
            ).map(([key, value, step]) => (
              <label key={key} className="flex flex-col gap-1 text-muted-foreground">
                <span>{t.reports.thresholdFields[key]}</span>
                <input
                  type="number"
                  step={step}
                  min={0}
                  className="rounded border border-border bg-background px-2 py-1 text-foreground"
                  value={value}
                  onChange={(event) => updateThreshold(key, Number(event.target.value))}
                />
              </label>
            ))}
          </div>
        </details>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <section className="space-y-3 rounded-[var(--radius)] border border-border bg-surface p-4 print:hidden">
          <h3 className="text-sm font-semibold text-foreground">{t.reports.insights}</h3>
          <p className="text-xs text-muted-foreground">{t.reports.draftNote}</p>
          {!report || report.insights.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t.reports.emptyInsights}</p>
          ) : (
            <div className="space-y-3">
              {report.insights.map((insight) => (
                <InsightCard key={insight.id} insight={insight} />
              ))}
            </div>
          )}
        </section>

        <section className="space-y-3">
          <h3 className="text-sm font-semibold text-foreground print:hidden">
            {t.reports.preview}
          </h3>
          {report ? (
            <ReportPreview report={report} insights={report.insights} />
          ) : (
            <p className="text-sm text-muted-foreground">{t.reports.emptyInsights}</p>
          )}
        </section>
      </div>
    </section>
  )
}
