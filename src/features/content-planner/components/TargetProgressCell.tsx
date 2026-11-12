import {
  calculateTargetProgress,
  latestMetricValue,
  targetsOfPost,
} from '@/domain/metrics/progress'
import type { MetricSnapshot, Post } from '@/domain/entities'
import type { MetricKey } from '@/domain/enums'
import { labelMetric } from '@/i18n/enumLabels'
import { useLocale } from '@/i18n/useLocale'

interface TargetProgressCellProps {
  post: Pick<Post, 'targetMetricKey' | 'targetMetricValue' | 'targetMetrics'>
  snapshots: MetricSnapshot[]
  platformLabel?: string
}

function MetricProgressRow({
  metricKey,
  targetMetricValue,
  actualValue,
}: {
  metricKey: MetricKey
  targetMetricValue: number
  actualValue: number | null
}) {
  const { t } = useLocale()
  const result = calculateTargetProgress(metricKey, targetMetricValue, actualValue)

  if (result.kind === 'no_data') {
    return (
      <div className="space-y-0.5">
        <p className="text-[11px] text-muted-foreground">{labelMetric(t, metricKey)}</p>
        <span className="text-xs text-muted-foreground">{t.planner.progress.noData}</span>
      </div>
    )
  }

  if (result.kind !== 'progress') return null

  return (
    <div className="min-w-[120px] space-y-0.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="text-muted-foreground">{labelMetric(t, metricKey)}</span>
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

export function TargetProgressCell({
  post,
  snapshots,
  platformLabel,
}: TargetProgressCellProps) {
  const { t } = useLocale()
  const targets = targetsOfPost(post)

  if (targets.length === 0) {
    return (
      <div className="space-y-0.5">
        {platformLabel ? (
          <p className="text-[11px] font-medium text-muted-foreground">{platformLabel}</p>
        ) : null}
        <span className="text-xs text-muted-foreground">{t.planner.progress.noTarget}</span>
      </div>
    )
  }

  return (
    <div className="space-y-1.5">
      {platformLabel ? (
        <p className="text-[11px] font-medium text-muted-foreground">{platformLabel}</p>
      ) : null}
      {targets.map((target) => (
        <MetricProgressRow
          key={target.metricKey}
          metricKey={target.metricKey}
          targetMetricValue={target.metricValue}
          actualValue={latestMetricValue(snapshots, target.metricKey)}
        />
      ))}
    </div>
  )
}
