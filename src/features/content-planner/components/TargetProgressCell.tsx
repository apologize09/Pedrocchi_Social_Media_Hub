import { calculateTargetProgress } from '@/domain/metrics/progress'
import type { MetricKey } from '@/domain/enums'
import { useLocale } from '@/i18n/useLocale'

interface TargetProgressCellProps {
  targetMetricKey?: MetricKey
  targetMetricValue?: number
  actualValue: number | null
  platformLabel?: string
}

export function TargetProgressCell({
  targetMetricKey,
  targetMetricValue,
  actualValue,
  platformLabel,
}: TargetProgressCellProps) {
  const { t } = useLocale()
  const result = calculateTargetProgress(targetMetricKey, targetMetricValue, actualValue)

  if (result.kind === 'no_target') {
    return (
      <div className="space-y-0.5">
        {platformLabel ? (
          <p className="text-[11px] font-medium text-muted-foreground">{platformLabel}</p>
        ) : null}
        <span className="text-xs text-muted-foreground">{t.planner.progress.noTarget}</span>
      </div>
    )
  }
  if (result.kind === 'no_data') {
    return (
      <div className="space-y-0.5">
        {platformLabel ? (
          <p className="text-[11px] font-medium text-muted-foreground">{platformLabel}</p>
        ) : null}
        <span className="text-xs text-muted-foreground">{t.planner.progress.noData}</span>
      </div>
    )
  }

  return (
    <div className="min-w-[120px] space-y-0.5">
      {platformLabel ? (
        <p className="text-[11px] font-medium text-muted-foreground">{platformLabel}</p>
      ) : null}
      <div className="mb-1 flex items-center justify-between text-xs">
        <span className="text-muted-foreground">{targetMetricKey}</span>
        <span className="font-medium tabular-nums text-foreground">
          {Math.round(result.displayPercent)}%
        </span>
      </div>
      <p className="text-[10px] tabular-nums text-muted-foreground">
        {actualValue ?? '—'} / {targetMetricValue}
      </p>
      <div className="h-1.5 overflow-hidden rounded-full bg-surface-muted">
        <div
          className="h-full rounded-full bg-brand"
          style={{ width: `${result.cappedPercent}%` }}
        />
      </div>
    </div>
  )
}
