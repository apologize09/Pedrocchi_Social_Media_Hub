import { useMemo, useState } from 'react'

import type { MetricSnapshot, Post } from '@/domain/entities'
import type { MetricKey, Platform } from '@/domain/enums'
import {
  calculateTargetProgress,
  latestMetricValue,
  targetsOfPost,
} from '@/domain/metrics/progress'
import { labelMetric, labelPlatform } from '@/i18n/enumLabels'
import { useLocale } from '@/i18n/useLocale'

type ProgressItem = {
  postId: string
  platform: Platform
  metricKey: MetricKey
  targetMetricValue: number
  actualValue: number
  displayPercent: number
  cappedPercent: number
}

type MissingItem = {
  postId: string
  platform: Platform
  metricKey: MetricKey
  targetMetricValue: number
}

interface TargetProgressGroupProps {
  posts: Post[]
  snapshotsByPost: Map<string, MetricSnapshot[]>
  /** When true, show platform labels (multi-platform content groups). */
  showPlatformLabels: boolean
}

function buildItems(
  posts: Post[],
  snapshotsByPost: Map<string, MetricSnapshot[]>,
): { withData: ProgressItem[]; missing: MissingItem[]; targetCount: number } {
  const withData: ProgressItem[] = []
  const missing: MissingItem[] = []
  let targetCount = 0

  for (const post of posts) {
    const targets = targetsOfPost(post)
    targetCount += targets.length
    const snaps = snapshotsByPost.get(post.id) ?? []
    for (const target of targets) {
      const actualValue = latestMetricValue(snaps, target.metricKey)
      const result = calculateTargetProgress(
        target.metricKey,
        target.metricValue,
        actualValue,
      )
      if (result.kind === 'progress' && actualValue !== null) {
        withData.push({
          postId: post.id,
          platform: post.platform,
          metricKey: target.metricKey,
          targetMetricValue: target.metricValue,
          actualValue,
          displayPercent: result.displayPercent,
          cappedPercent: result.cappedPercent,
        })
      } else {
        missing.push({
          postId: post.id,
          platform: post.platform,
          metricKey: target.metricKey,
          targetMetricValue: target.metricValue,
        })
      }
    }
  }

  return { withData, missing, targetCount }
}

function MetricProgressRow({ item }: { item: ProgressItem }) {
  const { t } = useLocale()
  return (
    <div className="min-w-[120px] space-y-0.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="text-muted-foreground">{labelMetric(t, item.metricKey)}</span>
        <span className="font-medium tabular-nums text-foreground">
          {Math.round(item.displayPercent)}%
        </span>
      </div>
      <p className="text-[10px] tabular-nums text-muted-foreground">
        {item.actualValue} / {item.targetMetricValue}
      </p>
      <div className="h-1.5 overflow-hidden rounded-full bg-surface-muted">
        <div
          className="h-full rounded-full bg-brand"
          style={{ width: `${item.cappedPercent}%` }}
        />
      </div>
    </div>
  )
}

/** Compact summary + expand for multi-platform / multi-metric target progress. */
export function TargetProgressGroup({
  posts,
  snapshotsByPost,
  showPlatformLabels,
}: TargetProgressGroupProps) {
  const { t } = useLocale()
  const [expanded, setExpanded] = useState(false)
  const { withData, missing, targetCount } = useMemo(
    () => buildItems(posts, snapshotsByPost),
    [posts, snapshotsByPost],
  )

  if (targetCount === 0) {
    return <span className="text-xs text-muted-foreground">{t.planner.progress.noTarget}</span>
  }

  if (withData.length === 0 && missing.length > 0 && !expanded) {
    return (
      <div className="max-w-[200px] space-y-1">
        <p className="text-xs text-muted-foreground">{t.planner.progress.noData}</p>
        <button
          type="button"
          className="text-[11px] font-medium text-brand hover:underline"
          onClick={() => setExpanded(true)}
        >
          {t.planner.progress.expand}
        </button>
      </div>
    )
  }

  const summaryByPlatform = new Map<Platform, ProgressItem[]>()
  for (const item of withData) {
    const list = summaryByPlatform.get(item.platform) ?? []
    list.push(item)
    summaryByPlatform.set(item.platform, list)
  }

  const platformOrder = posts.map((post) => post.platform)

  if (!expanded) {
    return (
      <div className="max-w-[220px] space-y-1">
        {platformOrder.map((platform) => {
          const items = summaryByPlatform.get(platform)
          if (!items || items.length === 0) return null
          const chips = items
            .map(
              (item) =>
                `${labelMetric(t, item.metricKey)} ${Math.round(item.displayPercent)}%`,
            )
            .join(' · ')
          return (
            <p key={platform} className="text-xs leading-snug text-foreground">
              {showPlatformLabels ? (
                <span className="font-medium text-muted-foreground">
                  {labelPlatform(t, platform)}{' '}
                </span>
              ) : null}
              <span className="tabular-nums">{chips}</span>
            </p>
          )
        })}
        {missing.length > 0 ? (
          <p className="text-[11px] text-muted-foreground">
            {t.planner.progress.hiddenMissing.replace('{count}', String(missing.length))}
          </p>
        ) : null}
        <button
          type="button"
          className="text-[11px] font-medium text-brand hover:underline"
          onClick={() => setExpanded(true)}
        >
          {t.planner.progress.expand}
        </button>
      </div>
    )
  }

  const missingByPlatform = new Map<Platform, MissingItem[]>()
  for (const item of missing) {
    const list = missingByPlatform.get(item.platform) ?? []
    list.push(item)
    missingByPlatform.set(item.platform, list)
  }

  return (
    <div className="max-w-[220px] space-y-2">
      {platformOrder.map((platform) => {
        const items = summaryByPlatform.get(platform) ?? []
        const missingItems = missingByPlatform.get(platform) ?? []
        if (items.length === 0 && missingItems.length === 0) return null
        return (
          <div key={platform} className="space-y-1.5">
            {showPlatformLabels ? (
              <p className="text-[11px] font-medium text-muted-foreground">
                {labelPlatform(t, platform)}
              </p>
            ) : null}
            {items.map((item) => (
              <MetricProgressRow
                key={`${item.postId}-${item.metricKey}`}
                item={item}
              />
            ))}
            {missingItems.length > 0 ? (
              <div className="space-y-0.5">
                {missingItems.map((item) => (
                  <p
                    key={`${item.postId}-${item.metricKey}-missing`}
                    className="text-[11px] text-muted-foreground"
                  >
                    {labelMetric(t, item.metricKey)} · {t.planner.progress.noData}
                  </p>
                ))}
              </div>
            ) : null}
          </div>
        )
      })}
      <button
        type="button"
        className="text-[11px] font-medium text-brand hover:underline"
        onClick={() => setExpanded(false)}
      >
        {t.planner.progress.collapse}
      </button>
    </div>
  )
}

/** @deprecated Prefer TargetProgressGroup for list rows. Kept for single-post callers. */
export function TargetProgressCell({
  post,
  snapshots,
  platformLabel,
}: {
  post: Pick<Post, 'targetMetricKey' | 'targetMetricValue' | 'targetMetrics' | 'platform' | 'id'>
  snapshots: MetricSnapshot[]
  platformLabel?: string
}) {
  const snapshotsByPost = useMemo(() => {
    const map = new Map<string, MetricSnapshot[]>()
    map.set(post.id, snapshots)
    return map
  }, [post.id, snapshots])

  return (
    <TargetProgressGroup
      posts={[post as Post]}
      snapshotsByPost={snapshotsByPost}
      showPlatformLabels={Boolean(platformLabel)}
    />
  )
}
