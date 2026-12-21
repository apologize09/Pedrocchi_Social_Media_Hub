import type { CoverageStats } from '@/domain/metrics/aggregate'
import { formatPercent } from '@/features/analytics/components/format'
import { useLocale } from '@/i18n/useLocale'

export function CoverageStrip({ coverage }: { coverage: CoverageStats }) {
  const { t } = useLocale()
  const items = [
    { label: t.analytics.coverage.views, value: coverage.pctViews },
    { label: t.analytics.coverage.reach, value: coverage.pctReach },
    { label: t.analytics.coverage.impressions, value: coverage.pctImpressions },
    { label: t.analytics.coverage.engagements, value: coverage.pctEngagementComponents },
    { label: t.analytics.coverage.snapshots, value: coverage.pctAnySnapshot },
  ]

  return (
    <div className="rounded-[var(--radius)] border border-dashed border-border bg-surface-muted/40 px-3 py-2">
      <p className="text-xs font-medium text-foreground">
        {t.analytics.coverage.title}{' '}
        <span className="font-normal text-muted-foreground">
          ({coverage.eligiblePublished} {t.analytics.coverage.eligible})
        </span>
      </p>
      <div className="mt-2 flex flex-wrap gap-3 text-xs text-muted-foreground">
        {items.map((item) => (
          <span key={item.label}>
            {item.label}:{' '}
            <span className="tabular-nums text-foreground">{formatPercent(item.value, 0)}</span>
          </span>
        ))}
      </div>
      <p className="mt-2 text-[11px] text-muted-foreground">{t.analytics.coverage.note}</p>
    </div>
  )
}
