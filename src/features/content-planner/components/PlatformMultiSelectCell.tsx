import { useEffect, useId, useRef, useState } from 'react'

import { PLATFORMS, type Platform } from '@/domain/enums'
import { labelPlatform } from '@/i18n/enumLabels'
import { useLocale } from '@/i18n/useLocale'
import { cn } from '@/lib/utils'

function sortPlatforms(platforms: Platform[]): Platform[] {
  const rank = new Map(PLATFORMS.map((platform, index) => [platform, index]))
  return [...platforms].sort(
    (left, right) =>
      (rank.get(left) ?? Number.MAX_SAFE_INTEGER) -
      (rank.get(right) ?? Number.MAX_SAFE_INTEGER),
  )
}

function samePlatformSet(left: Platform[], right: Platform[]): boolean {
  if (left.length !== right.length) return false
  const rightSet = new Set(right)
  return left.every((platform) => rightSet.has(platform))
}

interface PlatformMultiSelectCellProps {
  platforms: Platform[]
  onCommit: (platforms: Platform[]) => void | Promise<void>
}

/** Read-only platform labels; double-click opens a multi-select checklist. */
export function PlatformMultiSelectCell({
  platforms,
  onCommit,
}: PlatformMultiSelectCellProps) {
  const { t } = useLocale()
  const listId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<Platform[]>(() => sortPlatforms(platforms))

  useEffect(() => {
    if (!editing) setDraft(sortPlatforms(platforms))
  }, [platforms, editing])

  function finish(nextDraft: Platform[] = draft) {
    const next = sortPlatforms(nextDraft)
    setEditing(false)
    if (!samePlatformSet(next, platforms)) {
      void onCommit(next)
    }
  }

  useEffect(() => {
    if (!editing) return

    function onPointerDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        finish()
      }
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setDraft(sortPlatforms(platforms))
        setEditing(false)
      }
      if (event.key === 'Enter') {
        event.preventDefault()
        finish()
      }
    }

    // Capture phase so we close before underlying cells see the event.
    document.addEventListener('mousedown', onPointerDown, true)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown, true)
      document.removeEventListener('keydown', onKeyDown)
    }
    // finish closes over latest draft/platforms via render; rebind when they change.
  }, [editing, draft, platforms, onCommit])

  function toggle(platform: Platform) {
    setDraft((prev) => {
      if (prev.includes(platform)) {
        if (prev.length === 1) return prev
        return prev.filter((item) => item !== platform)
      }
      return sortPlatforms([...prev, platform])
    })
  }

  if (!editing) {
    return (
      <div
        role="button"
        tabIndex={0}
        className="cursor-default rounded px-0.5 py-0.5 outline-none focus-visible:ring-1 focus-visible:ring-brand"
        title={t.planner.platformCell.doubleClickHint}
        aria-label={`${t.planner.columns.platform}: ${platforms.map((platform) => labelPlatform(t, platform)).join(', ')}. ${t.planner.platformCell.doubleClickHint}`}
        onDoubleClick={(event) => {
          event.preventDefault()
          setDraft(sortPlatforms(platforms))
          setEditing(true)
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === 'F2') {
            event.preventDefault()
            setDraft(sortPlatforms(platforms))
            setEditing(true)
          }
        }}
      >
        <ul className="space-y-0.5">
          {platforms.map((platform) => (
            <li key={platform} className="text-xs leading-tight text-foreground">
              {labelPlatform(t, platform)}
            </li>
          ))}
        </ul>
      </div>
    )
  }

  return (
    <div ref={rootRef} className="relative z-20 min-w-[9rem]">
      <div
        className={cn(
          'absolute left-0 top-0 w-max min-w-[9.5rem] rounded border border-brand bg-surface p-2 shadow-md',
        )}
        role="group"
        aria-labelledby={listId}
        onMouseDown={(event) => event.stopPropagation()}
        onClick={(event) => event.stopPropagation()}
        onDoubleClick={(event) => event.stopPropagation()}
      >
        <p id={listId} className="mb-1.5 text-[11px] text-muted-foreground">
          {t.planner.drawer.platforms}
        </p>
        <div className="space-y-1">
          {PLATFORMS.map((platform) => (
            <label
              key={platform}
              className="flex cursor-pointer items-center gap-1.5 text-xs text-foreground"
            >
              <input
                type="checkbox"
                checked={draft.includes(platform)}
                onChange={() => toggle(platform)}
              />
              <span>{labelPlatform(t, platform)}</span>
            </label>
          ))}
        </div>
        <button
          type="button"
          className="mt-2 text-[11px] font-medium text-brand hover:underline"
          onMouseDown={(event) => {
            // Close on mousedown + preventDefault so the leftover click
            // cannot fall through onto the platform cell under the popover.
            event.preventDefault()
            event.stopPropagation()
            finish()
          }}
        >
          {t.planner.platformCell.done}
        </button>
      </div>
    </div>
  )
}
