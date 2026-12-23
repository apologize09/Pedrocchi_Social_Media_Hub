import type { ReactNode } from 'react'

import type { ContentType, Platform } from '@/domain/enums'
import { AnalyticsFilterBar } from '@/features/analytics/components/AnalyticsFilterBar'
import { CoverageStrip } from '@/features/analytics/components/CoverageStrip'
import { formatMetric, formatPercent } from '@/features/analytics/components/format'
import { GroupBars } from '@/features/analytics/components/GroupBars'
import { KpiCard } from '@/features/analytics/components/KpiCard'
import { TrendChart } from '@/features/analytics/components/TrendChart'
import { formatZoned } from '@/domain/time/zoned'
import { useAnalyticsWorkspaceData } from '@/hooks/useAnalyticsWorkspaceData'
import { labelContentType, labelPlatform, labelStatus } from '@/i18n/enumLabels'
import { useLocale } from '@/i18n/useLocale'

export function OverviewPage() {
  const { t } = useLocale()
  const data = useAnalyticsWorkspaceData()

  if (data.status === 'loading') {
    return <p className="text-sm text-muted-foreground">{t.loadingWorkspace}</p>
  }
  if (data.status === 'error') {
    return <p className="text-sm text-danger">{data.error}</p>
  }

  return (
    <section className="space-y-5">
      <header>
        <h2 className="text-2xl font-semibold tracking-tight text-foreground">
          {t.pages.overview.title}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">{t.pages.overview.description}</p>
      </header>

      <AnalyticsFilterBar creators={data.creators} campaigns={data.campaigns} showGranularity />

      <CoverageStrip coverage={data.coverage} />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        <KpiCard
          label={t.analytics.kpi.content}
          value={data.currentTotals.contentCount}
          comparison={data.comparisons.contentCount}
          hint={t.analytics.hints.content}
          coverageLabel={`${t.analytics.coverage.short}: ${formatPercent(data.coverage.pctAnySnapshot, 0)}`}
        />
        <KpiCard
          label={t.analytics.kpi.views}
          value={data.currentTotals.views}
          comparison={data.comparisons.views}
          hint={t.analytics.hints.views}
          coverageLabel={`${t.analytics.coverage.short}: ${formatPercent(data.coverage.pctViews, 0)}`}
        />
        <KpiCard
          label={t.analytics.kpi.reach}
          value={data.currentTotals.reach}
          comparison={data.comparisons.reach}
          hint={t.analytics.hints.reach}
          coverageLabel={`${t.analytics.coverage.short}: ${formatPercent(data.coverage.pctReach, 0)}`}
        />
        <KpiCard
          label={t.analytics.kpi.impressions}
          value={data.currentTotals.impressions}
          comparison={data.comparisons.impressions}
          hint={t.analytics.hints.impressions}
          coverageLabel={`${t.analytics.coverage.short}: ${formatPercent(data.coverage.pctImpressions, 0)}`}
        />
        <KpiCard
          label={t.analytics.kpi.engagements}
          value={data.currentTotals.engagements}
          comparison={data.comparisons.engagements}
          hint={t.analytics.hints.engagements}
          partial={data.currentTotals.engagementsPartial}
          coverageLabel={`${t.analytics.coverage.short}: ${formatPercent(data.coverage.pctEngagementComponents, 0)}`}
        />
        <KpiCard
          label={t.analytics.kpi.rate}
          value={data.currentTotals.weightedEngagementRateByReach}
          comparison={data.comparisons.weightedEngagementRateByReach}
          format="percent"
          digits={1}
          hint={t.analytics.hints.rate}
        />
        <KpiCard
          label={t.analytics.kpi.target}
          value={data.currentTotals.targetAchievement}
          comparison={data.comparisons.targetAchievement}
          format="percent"
          digits={1}
          hint={t.analytics.hints.target}
        />
      </div>

      <section className="rounded-[var(--radius)] border border-border bg-surface p-4">
        <h3 className="text-sm font-semibold text-foreground">{t.analytics.sections.trend}</h3>
        <div className="mt-3">
          <TrendChart data={data.trend} />
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <GroupBars
          data={data.platformRows.map((row) => ({
            ...row,
            label: labelPlatform(t, row.key as Platform),
          }))}
          title={t.analytics.sections.platform}
        />
        <GroupBars
          data={data.contentTypeRows.map((row) => ({
            ...row,
            label: labelContentType(t, row.key as ContentType),
          }))}
          title={t.analytics.sections.contentType}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <ListPanel title={t.analytics.sections.topPosts}>
          {data.topPosts.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t.analytics.empty}</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {data.topPosts.map((post) => (
                <li key={post.id} className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-foreground">{post.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {post.platforms.map((platform) => labelPlatform(t, platform)).join(' · ')}
                      {post.publishedAt
                        ? ` · ${formatZoned(post.publishedAt, data.timezone, 'yyyy-MM-dd')}`
                        : ''}
                    </p>
                  </div>
                  <span className="tabular-nums text-foreground">
                    {formatMetric(post.metricValue)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </ListPanel>

        <ListPanel title={t.analytics.sections.upcoming}>
          {data.upcoming.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t.analytics.empty}</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {data.upcoming.slice(0, 8).map((item) => (
                <li key={item.id} className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-foreground">{item.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {item.platforms.map((platform) => labelPlatform(t, platform)).join(' · ')} ·{' '}
                      {labelStatus(t, item.status)}
                    </p>
                  </div>
                  <span className="text-xs tabular-nums text-muted-foreground">
                    {item.scheduledAt
                      ? formatZoned(item.scheduledAt, data.timezone, 'MM-dd HH:mm')
                      : '—'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </ListPanel>

        <ListPanel title={t.analytics.sections.attention}>
          {data.attention.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t.analytics.empty}</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {data.attention.slice(0, 8).map((item) => (
                <li key={item.id}>
                  <p className="truncate font-medium text-foreground">{item.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {item.platforms.map((platform) => labelPlatform(t, platform)).join(' · ')} ·{' '}
                    {labelStatus(t, item.status)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </ListPanel>
      </div>
    </section>
  )
}

function ListPanel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-[var(--radius)] border border-border bg-surface p-4">
      <h3 className="text-sm font-semibold text-foreground">{title}</h3>
      <div className="mt-3">{children}</div>
    </section>
  )
}
