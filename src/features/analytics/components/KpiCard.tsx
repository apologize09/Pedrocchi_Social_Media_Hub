import type { PeriodComparison } from '@/domain/metrics/aggregate'
import { formatDelta, formatMetric, formatPercent } from '@/features/analytics/components/format'
import { cn } from '@/lib/utils'

interface KpiCardProps {
  label: string
  value: number | null
  comparison?: PeriodComparison
  format?: 'number' | 'percent'
  digits?: number
  hint?: string
  coverageLabel?: string
  partial?: boolean
}

export function KpiCard({
  label,
  value,
  comparison,
  format = 'number',
  digits = 0,
  hint,
  coverageLabel,
  partial,
}: KpiCardProps) {
  const display =
    format === 'percent' ? formatPercent(value, digits || 1) : formatMetric(value, digits)
  const delta = comparison ? formatDelta(comparison.deltaPercent) : null

  return (
    <article className="rounded-[var(--radius)] border border-border bg-surface p-3">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs text-muted-foreground" title={hint}>
          {label}
        </p>
        {partial ? (
          <span className="rounded border border-warning/40 px-1.5 py-0.5 text-[10px] text-warning">
            partial
          </span>
        ) : null}
      </div>
      <p className="mt-2 text-xl font-semibold tabular-nums tracking-tight text-foreground">
        {display}
      </p>
      {delta !== null && (
        <p
          className={cn(
            'mt-1 text-xs tabular-nums',
            comparison?.deltaPercent === null
              ? 'text-muted-foreground'
              : (comparison?.deltaPercent ?? 0) >= 0
                ? 'text-success'
                : 'text-danger',
          )}
        >
          {delta}
        </p>
      )}
      {coverageLabel ? (
        <p className="mt-1 text-[11px] text-muted-foreground">{coverageLabel}</p>
      ) : null}
    </article>
  )
}
