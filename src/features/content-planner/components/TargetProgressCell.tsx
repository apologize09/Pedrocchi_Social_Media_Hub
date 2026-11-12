import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import type { MetricSnapshot, Post } from '@/domain/entities'
import type { MetricKey, Platform } from '@/domain/enums'
import {
  calculateTargetProgress,
  latestMetricValue,
  targetsOfPost,
} from '@/domain/metrics/progress'
import { labelMetric, labelPlatform } from '@/i18n/enumLabels'
import { useLocale } from '@/i18n/useLocale'
import { cn } from '@/lib/utils'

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

function MetricDetail({ item }: { item: ProgressItem }) {
  const { t } = useLocale()
  return (
    <div className="min-w-0 space-y-0.5">
      <div className="flex items-baseline justify-between gap-3 text-xs">
        <span className="text-muted-foreground">{labelMetric(t, item.metricKey)}</span>
        <span className="font-medium tabular-nums text-foreground">
          {Math.round(item.displayPercent)}%
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-surface-muted">
        <div
          className="h-full rounded-full bg-brand"
          style={{ width: `${item.cappedPercent}%` }}
        />
      </div>
      <p className="text-[10px] tabular-nums text-muted-foreground">
        {item.actualValue} / {item.targetMetricValue}
      </p>
    </div>
  )
}

type PanelPosition = { top: number; left: number }

/** Compact summary; details open in a right-side flyout so the table row stays short. */
export function TargetProgressGroup({
  posts,
  snapshotsByPost,
  showPlatformLabels,
}: TargetProgressGroupProps) {
  const { t } = useLocale()
  const rootRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const [expanded, setExpanded] = useState(false)
  const [panelPos, setPanelPos] = useState<PanelPosition | null>(null)
  const { withData, missing, targetCount } = useMemo(
    () => buildItems(posts, snapshotsByPost),
    [posts, snapshotsByPost],
  )

  const platformOrder = posts.map((post) => post.platform)

  const summaryByPlatform = useMemo(() => {
    const map = new Map<Platform, ProgressItem[]>()
    for (const item of withData) {
      const list = map.get(item.platform) ?? []
      list.push(item)
      map.set(item.platform, list)
    }
    return map
  }, [withData])

  const missingByPlatform = useMemo(() => {
    const map = new Map<Platform, MissingItem[]>()
    for (const item of missing) {
      const list = map.get(item.platform) ?? []
      list.push(item)
      map.set(item.platform, list)
    }
    return map
  }, [missing])

  function updatePanelPosition() {
    const anchor = rootRef.current
    if (!anchor) return
    const rect = anchor.getBoundingClientRect()
    const panelWidth = 320
    const gap = 8
    const preferredLeft = rect.right + gap
    const fitsRight = preferredLeft + panelWidth <= window.innerWidth - 8
    const left = fitsRight
      ? preferredLeft
      : Math.max(8, rect.left - panelWidth - gap)
    const top = Math.min(
      Math.max(8, rect.top),
      window.innerHeight - 8 - (panelRef.current?.offsetHeight ?? 200),
    )
    setPanelPos({ top, left })
  }

  useLayoutEffect(() => {
    if (!expanded) {
      setPanelPos(null)
      return
    }
    updatePanelPosition()
  }, [expanded, withData, missing])

  useEffect(() => {
    if (!expanded) return

    function onScrollOrResize() {
      updatePanelPosition()
    }
    function onPointerDown(event: MouseEvent) {
      const target = event.target as Node
      if (rootRef.current?.contains(target) || panelRef.current?.contains(target)) {
        return
      }
      setExpanded(false)
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setExpanded(false)
    }

    window.addEventListener('scroll', onScrollOrResize, true)
    window.addEventListener('resize', onScrollOrResize)
    document.addEventListener('mousedown', onPointerDown, true)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('scroll', onScrollOrResize, true)
      window.removeEventListener('resize', onScrollOrResize)
      document.removeEventListener('mousedown', onPointerDown, true)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [expanded])

  if (targetCount === 0) {
    return <span className="text-xs text-muted-foreground">{t.planner.progress.noTarget}</span>
  }

  const platformLabelWidth = showPlatformLabels ? '4.75rem' : '0px'

  const summaryRows = platformOrder
    .map((platform) => {
      const items = summaryByPlatform.get(platform)
      if (!items || items.length === 0) return null
      const chips = items
        .map(
          (item) =>
            `${labelMetric(t, item.metricKey)} ${Math.round(item.displayPercent)}%`,
        )
        .join(' · ')
      return (
        <div
          key={platform}
          className="grid items-baseline gap-x-2 text-xs leading-snug"
          style={{ gridTemplateColumns: `${platformLabelWidth} minmax(0, 1fr)` }}
        >
          {showPlatformLabels ? (
            <span className="truncate font-medium text-muted-foreground">
              {labelPlatform(t, platform)}
            </span>
          ) : (
            <span />
          )}
          <span className="min-w-0 whitespace-normal break-words tabular-nums text-foreground">
            {chips}
          </span>
        </div>
      )
    })
    .filter(Boolean)

  const detailPanel =
    expanded && panelPos
      ? createPortal(
          <div
            ref={panelRef}
            role="dialog"
            aria-label={t.planner.columns.targetProgress}
            className={cn(
              'fixed z-50 w-[320px] rounded-[var(--radius)] border border-border bg-surface p-3 shadow-lg',
            )}
            style={{ top: panelPos.top, left: panelPos.left }}
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="text-[11px] font-medium text-muted-foreground">
                {t.planner.columns.targetProgress}
              </p>
              <button
                type="button"
                className="text-[11px] font-medium text-brand hover:underline"
                onMouseDown={(event) => {
                  event.preventDefault()
                  event.stopPropagation()
                  setExpanded(false)
                }}
              >
                {t.planner.progress.collapse}
              </button>
            </div>
            <div className="space-y-3">
              {platformOrder.map((platform) => {
                const items = summaryByPlatform.get(platform) ?? []
                const missingItems = missingByPlatform.get(platform) ?? []
                if (items.length === 0 && missingItems.length === 0) return null
                return (
                  <div
                    key={platform}
                    className="grid gap-x-3 gap-y-2"
                    style={{
                      gridTemplateColumns: showPlatformLabels
                        ? '4.75rem minmax(0, 1fr)'
                        : 'minmax(0, 1fr)',
                    }}
                  >
                    {showPlatformLabels ? (
                      <div className="pt-0.5 text-[11px] font-medium leading-snug text-muted-foreground">
                        {labelPlatform(t, platform)}
                      </div>
                    ) : null}
                    <div className="space-y-2">
                      {items.map((item) => (
                        <MetricDetail
                          key={`${item.postId}-${item.metricKey}`}
                          item={item}
                        />
                      ))}
                      {missingItems.map((item) => (
                        <p
                          key={`${item.postId}-${item.metricKey}-missing`}
                          className="text-[11px] text-muted-foreground"
                        >
                          {labelMetric(t, item.metricKey)} · {t.planner.progress.noData}
                        </p>
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>,
          document.body,
        )
      : null

  return (
    <div ref={rootRef} className="w-full min-w-[360px]">
      {withData.length === 0 ? (
        <p className="text-xs text-muted-foreground">{t.planner.progress.noData}</p>
      ) : (
        <div className="space-y-0.5">{summaryRows}</div>
      )}
      {missing.length > 0 ? (
        <p className="mt-0.5 text-[11px] text-muted-foreground">
          {t.planner.progress.hiddenMissing.replace('{count}', String(missing.length))}
        </p>
      ) : null}
      <button
        type="button"
        className="mt-1 text-[11px] font-medium text-brand hover:underline"
        aria-expanded={expanded}
        onClick={() => setExpanded((open) => !open)}
      >
        {expanded ? t.planner.progress.collapse : t.planner.progress.expand}
      </button>
      {detailPanel}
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
