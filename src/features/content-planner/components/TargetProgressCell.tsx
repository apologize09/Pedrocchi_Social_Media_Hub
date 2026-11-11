import { calculateTargetProgress } from '@/domain/metrics/progress'
import type { MetricKey } from '@/domain/enums'
import { useLocale } from '@/i18n/useLocale'

interface TargetProgressCellProps {
  targetMetricKey?: MetricKey
  targetMetricValue?: number
  actualValue: number | null
}

export function TargetProgressCell({
  targetMetricKey,
  targetMetricValue,
  actualValue,
}: TargetProgressCellProps) {
  const { t } = useLocale()
  const result = calculateTargetProgress(targetMetricKey, targetMetricValue, actualValue)

  if (result.kind === 'no_target') {
    return <span className="text-xs text-muted-foreground">{t.planner.progress.noTarget}</span>
  }
  if (result.kind === 'no_data') {
    return <span className="text-xs text-muted-foreground">{t.planner.progress.noData}</span>
  }

  return (
    <div className="min-w-[120px]">
      <div className="mb-1 flex items-center justify-between text-xs">
        <span className="text-muted-foreground">{targetMetricKey}</span>
        <span className="font-medium tabular-nums text-foreground">
          {Math.round(result.displayPercent)}%
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-surface-muted">
        <div
          className="h-full rounded-full bg-brand"
          style={{ width: `${result.cappedPercent}%` }}
        />
      </div>
    </div>
  )
}
