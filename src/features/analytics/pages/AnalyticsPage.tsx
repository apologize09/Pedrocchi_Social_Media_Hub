import type { ContentType, Platform } from '@/domain/enums'
import type { GroupMetricRow, TopPostRow } from '@/domain/metrics/aggregate'
import { AnalyticsFilterBar } from '@/features/analytics/components/AnalyticsFilterBar'
import { CoverageStrip } from '@/features/analytics/components/CoverageStrip'
import { formatMetric, formatPercent } from '@/features/analytics/components/format'
import { GroupBars } from '@/features/analytics/components/GroupBars'
import { KpiCard } from '@/features/analytics/components/KpiCard'
import { TrendChart } from '@/features/analytics/components/TrendChart'
import { formatZoned } from '@/domain/time/zoned'
import { useAnalyticsWorkspaceData } from '@/hooks/useAnalyticsWorkspaceData'
import { labelContentType, labelPlatform } from '@/i18n/enumLabels'
import { useLocale } from '@/i18n/useLocale'

export function AnalyticsPage() {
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
          {t.pages.analytics.title}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">{t.pages.analytics.description}</p>
      </header>

      <AnalyticsFilterBar
        creators={data.creators}
        campaigns={data.campaigns}
        showMetric
        showGranularity
        showCreatorRankingControls
      />

      <CoverageStrip coverage={data.coverage} />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        <KpiCard
          label={t.analytics.kpi.content}
          value={data.currentTotals.contentCount}
          comparison={data.comparisons.contentCount}
          hint={t.analytics.hints.content}
        />
        <KpiCard
          label={t.analytics.kpi.published}
          value={data.currentTotals.publishedCount}
          comparison={data.comparisons.publishedCount}
          hint={t.analytics.hints.published}
        />
        <KpiCard
          label={t.analytics.kpi.views}
          value={data.currentTotals.views}
          comparison={data.comparisons.views}
          hint={t.analytics.hints.views}
        />
        <KpiCard
          label={t.analytics.kpi.reach}
          value={data.currentTotals.reach}
          comparison={data.comparisons.reach}
          hint={t.analytics.hints.reach}
        />
        <KpiCard
          label={t.analytics.kpi.impressions}
          value={data.currentTotals.impressions}
          comparison={data.comparisons.impressions}
          hint={t.analytics.hints.impressions}
        />
        <KpiCard
          label={t.analytics.kpi.rateByViews}
          value={data.currentTotals.weightedEngagementRateByViews}
          format="percent"
          digits={1}
          hint={t.analytics.hints.rateByViews}
          partial={data.currentTotals.engagementsPartial}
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
        <p className="mt-1 text-xs text-muted-foreground">{t.analytics.charts.platformSumNote}</p>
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

      <div className="grid gap-4 lg:grid-cols-2">
        <MetricTable
          title={t.analytics.sections.campaign}
          rows={data.campaignRows}
          empty={t.analytics.empty}
        />
        <EngagementBreakdown
          likes={data.currentTotals.likes}
          comments={data.currentTotals.comments}
          shares={data.currentTotals.shares}
          saves={data.currentTotals.saves}
          engagements={data.currentTotals.engagements}
          partial={data.currentTotals.engagementsPartial}
        />
      </div>

      <TopContentTable rows={data.topPosts} empty={t.analytics.empty} timezone={data.timezone} />

      <section className="rounded-[var(--radius)] border border-border bg-surface p-4">
        <h3 className="text-sm font-semibold text-foreground">{t.analytics.sections.creatorRanking}</h3>
        <p className="mt-1 text-xs text-muted-foreground">{t.analytics.rank.sampleNote}</p>
        <div className="mt-3 overflow-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-surface-muted/70 text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-2 py-2">{t.analytics.rank.creator}</th>
                <th className="px-2 py-2">{t.analytics.rank.contents}</th>
                <th className="px-2 py-2">{t.analytics.rank.posts}</th>
                <th className="px-2 py-2">{t.analytics.rank.views}</th>
                <th className="px-2 py-2">{t.analytics.rank.reach}</th>
                <th className="px-2 py-2">{t.analytics.rank.engagements}</th>
                <th className="px-2 py-2">{t.analytics.rank.rate}</th>
                <th className="px-2 py-2">{t.analytics.rank.avgViewsContent}</th>
              </tr>
            </thead>
            <tbody>
              {data.creatorRanks.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-2 py-4 text-muted-foreground">
                    {t.analytics.empty}
                  </td>
                </tr>
              ) : (
                data.creatorRanks.map((row) => (
                  <tr key={row.creatorId ?? 'unassigned'} className="border-t border-border/70">
                    <td className="px-2 py-2 font-medium">{row.creatorName}</td>
                    <td className="px-2 py-2 tabular-nums">{row.contentCount}</td>
                    <td className="px-2 py-2 tabular-nums">{row.publishedCount}</td>
                    <td className="px-2 py-2 tabular-nums">{formatMetric(row.views)}</td>
                    <td className="px-2 py-2 tabular-nums">{formatMetric(row.reach)}</td>
                    <td className="px-2 py-2 tabular-nums">{formatMetric(row.engagements)}</td>
                    <td className="px-2 py-2 tabular-nums">
                      {formatPercent(row.weightedEngagementRateByReach)}
                    </td>
                    <td className="px-2 py-2 tabular-nums">
                      {formatMetric(row.averageViewsPerContent, 1)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-[var(--radius)] border border-border bg-surface p-4">
        <h3 className="text-sm font-semibold text-foreground">{t.analytics.sections.frequency}</h3>
        <p className="mt-1 text-xs text-muted-foreground">{t.analytics.sections.frequencyHint}</p>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {data.trend.map((point) => (
            <li
              key={point.key}
              className="rounded border border-border/70 px-3 py-2 text-sm"
            >
              <p className="text-xs text-muted-foreground">{point.label}</p>
              <p className="mt-1 font-semibold tabular-nums text-foreground">
                {point.publishedCount}
              </p>
              {point.platformPostCount !== point.publishedCount ? (
                <p className="text-[11px] text-muted-foreground">
                  {t.analytics.rank.posts}: {point.platformPostCount}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      </section>
    </section>
  )
}

function TopContentTable({
  rows,
  empty,
  timezone,
}: {
  rows: TopPostRow[]
  empty: string
  timezone: string
}) {
  const { t } = useLocale()
  return (
    <section className="rounded-[var(--radius)] border border-border bg-surface p-4">
      <h3 className="text-sm font-semibold text-foreground">{t.analytics.sections.topPosts}</h3>
      <p className="mt-1 text-xs text-muted-foreground">{t.analytics.hints.topContent}</p>
      <div className="mt-3 overflow-auto">
        <table className="min-w-full text-sm">
          <thead className="text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-2 py-1">{t.analytics.rank.name}</th>
              <th className="px-2 py-1">{t.analytics.rank.platforms}</th>
              <th className="px-2 py-1">{t.analytics.rank.views}</th>
              <th className="px-2 py-1">{t.analytics.rank.lastPublished}</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-2 py-3 text-muted-foreground">
                  {empty}
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.id} className="border-t border-border/70">
                  <td className="px-2 py-1.5 font-medium">{row.title}</td>
                  <td className="px-2 py-1.5 text-xs text-muted-foreground">
                    {row.platforms.map((platform) => labelPlatform(t, platform)).join(' · ')}
                  </td>
                  <td className="px-2 py-1.5 tabular-nums">{formatMetric(row.metricValue)}</td>
                  <td className="px-2 py-1.5 tabular-nums text-muted-foreground">
                    {row.publishedAt ? formatZoned(row.publishedAt, timezone, 'yyyy-MM-dd') : '—'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function MetricTable({
  title,
  rows,
  empty,
}: {
  title: string
  rows: GroupMetricRow[]
  empty: string
}) {
  const { t } = useLocale()
  return (
    <section className="rounded-[var(--radius)] border border-border bg-surface p-4">
      <h3 className="text-sm font-semibold text-foreground">{title}</h3>
      <div className="mt-3 overflow-auto">
        <table className="min-w-full text-sm">
          <thead className="text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-2 py-1">{t.analytics.rank.name}</th>
              <th className="px-2 py-1">{t.analytics.rank.contents}</th>
              <th className="px-2 py-1">{t.analytics.rank.posts}</th>
              <th className="px-2 py-1">{t.analytics.rank.views}</th>
              <th className="px-2 py-1">{t.analytics.rank.rate}</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-2 py-3 text-muted-foreground">
                  {empty}
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.key} className="border-t border-border/70">
                  <td className="px-2 py-1.5">{row.label}</td>
                  <td className="px-2 py-1.5 tabular-nums">{row.contentCount}</td>
                  <td className="px-2 py-1.5 tabular-nums">{row.publishedCount}</td>
                  <td className="px-2 py-1.5 tabular-nums">{formatMetric(row.views)}</td>
                  <td className="px-2 py-1.5 tabular-nums">
                    {formatPercent(row.weightedEngagementRateByReach)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function EngagementBreakdown({
  likes,
  comments,
  shares,
  saves,
  engagements,
  partial,
}: {
  likes: number | null
  comments: number | null
  shares: number | null
  saves: number | null
  engagements: number | null
  partial: boolean
}) {
  const { t } = useLocale()
  const items: Array<{ label: string; value: number | null }> = [
    { label: t.analytics.metrics.likes, value: likes },
    { label: t.analytics.metrics.comments, value: comments },
    { label: t.analytics.metrics.shares, value: shares },
    { label: t.analytics.metrics.saves, value: saves },
    { label: t.analytics.metrics.engagements, value: engagements },
  ]

  return (
    <section className="rounded-[var(--radius)] border border-border bg-surface p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-foreground">
          {t.analytics.sections.engagementBreakdown}
        </h3>
        {partial ? (
          <span className="text-[11px] text-warning">{t.analytics.partial}</span>
        ) : null}
      </div>
      <p className="mt-1 text-xs text-muted-foreground">{t.analytics.hints.engagements}</p>
      <dl className="mt-3 grid grid-cols-2 gap-3">
        {items.map((item) => (
          <div key={item.label}>
            <dt className="text-xs text-muted-foreground">{item.label}</dt>
            <dd className="mt-1 text-sm font-semibold tabular-nums text-foreground">
              {formatMetric(item.value)}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
