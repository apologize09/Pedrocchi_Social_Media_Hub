import { format, parseISO } from 'date-fns'
import { useMemo, useState } from 'react'

import { Button } from '@/components/ui/button'
import type { Campaign, Creator, Post } from '@/domain/entities'
import {
  CONTENT_TYPES,
  METRIC_KEYS,
  PLATFORMS,
  POST_STATUSES,
  type ContentType,
  type MetricKey,
  type Platform,
  type PostStatus,
} from '@/domain/enums'
import {
  syncPrimaryTarget,
  type PlatformTargetDraft,
} from '@/features/content-planner/lib/targetSync'
import { createId } from '@/domain/ids'
import {
  labelContentType,
  labelMetric,
  labelPlatform,
  labelStatus,
} from '@/i18n/enumLabels'
import { useLocale } from '@/i18n/useLocale'
import { cn } from '@/lib/utils'

export type { PlatformTargetDraft }

export type PostFormDraft = {
  title: string
  platforms: Platform[]
  contentType: ContentType
  status: PostStatus
  scheduledAt?: string
  publishedAt?: string
  caption: string
  hashtags: string[]
  postUrl: string
  notes: string
  creatorId?: string
  campaignId?: string
  /** Targets keyed by platform for create (multi) or edit (single platform key). */
  targetsByPlatform: Partial<Record<Platform, PlatformTargetDraft[]>>
}

export type CreatePostPayload = {
  contentGroupId: string
  title: string
  platforms: Platform[]
  contentType: ContentType
  status: PostStatus
  scheduledAt?: string
  publishedAt?: string
  caption?: string
  hashtags: string[]
  postUrl?: string
  notes?: string
  creatorId?: string
  campaignId?: string
  targetsByPlatform: Partial<Record<Platform, PlatformTargetDraft[]>>
}

interface PostDetailDrawerProps {
  mode: 'create' | 'edit'
  open: boolean
  post: Post | null
  creators: Creator[]
  campaigns: Campaign[]
  onClose: () => void
  onCreate: (payload: CreatePostPayload) => Promise<void>
  onSave: (postId: string, patch: Partial<Post>) => Promise<void>
}

function toDatetimeLocal(value?: string) {
  if (!value) return ''
  try {
    return format(parseISO(value), "yyyy-MM-dd'T'HH:mm")
  } catch {
    return ''
  }
}

function fromDatetimeLocal(value: string): string | undefined {
  if (!value) return undefined
  return new Date(value).toISOString()
}

function targetsFromPost(post: Post): PlatformTargetDraft[] {
  if (post.targetMetrics && post.targetMetrics.length > 0) {
    return post.targetMetrics.map((item) => ({
      metricKey: item.metricKey,
      metricValue: item.metricValue,
    }))
  }
  if (post.targetMetricKey !== undefined && post.targetMetricValue !== undefined) {
    return [{ metricKey: post.targetMetricKey, metricValue: post.targetMetricValue }]
  }
  return []
}

function draftFromPost(post: Post): PostFormDraft {
  return {
    title: post.title,
    platforms: [post.platform],
    contentType: post.contentType,
    status: post.status,
    scheduledAt: post.scheduledAt,
    publishedAt: post.publishedAt,
    caption: post.caption ?? '',
    hashtags: post.hashtags,
    postUrl: post.postUrl ?? '',
    notes: post.notes ?? '',
    creatorId: post.creatorId,
    campaignId: post.campaignId,
    targetsByPlatform: {
      [post.platform]: targetsFromPost(post),
    },
  }
}

function emptyDraft(): PostFormDraft {
  return {
    title: '',
    platforms: ['instagram'],
    contentType: 'reel',
    status: 'draft',
    caption: '',
    hashtags: [],
    postUrl: '',
    notes: '',
    targetsByPlatform: {
      instagram: [],
    },
  }
}

export function PostDetailDrawer({
  mode,
  open,
  post,
  creators,
  campaigns,
  onClose,
  onCreate,
  onSave,
}: PostDetailDrawerProps) {
  if (!open) return null
  if (mode === 'edit' && !post) return null
  return (
    <PostDetailDrawerForm
      key={mode === 'edit' && post ? post.id : 'create'}
      mode={mode}
      post={post}
      creators={creators}
      campaigns={campaigns}
      onClose={onClose}
      onCreate={onCreate}
      onSave={onSave}
    />
  )
}

function PostDetailDrawerForm({
  mode,
  post,
  creators,
  campaigns,
  onClose,
  onCreate,
  onSave,
}: {
  mode: 'create' | 'edit'
  post: Post | null
  creators: Creator[]
  campaigns: Campaign[]
  onClose: () => void
  onCreate: (payload: CreatePostPayload) => Promise<void>
  onSave: (postId: string, patch: Partial<Post>) => Promise<void>
}) {
  const { t } = useLocale()
  const [draft, setDraft] = useState<PostFormDraft>(() =>
    mode === 'edit' && post ? draftFromPost(post) : emptyDraft(),
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const activePlatforms = useMemo(() => draft.platforms, [draft.platforms])
  const canSubmit = draft.title.trim().length > 0 && draft.platforms.length > 0

  function togglePlatform(platform: Platform) {
    setDraft((prev) => {
      const exists = prev.platforms.includes(platform)
      if (exists && prev.platforms.length === 1) return prev
      const platforms = exists
        ? prev.platforms.filter((item) => item !== platform)
        : [...prev.platforms, platform]
      const targetsByPlatform = { ...prev.targetsByPlatform }
      if (!exists && !targetsByPlatform[platform]) {
        targetsByPlatform[platform] = []
      }
      if (exists) {
        delete targetsByPlatform[platform]
      }
      return { ...prev, platforms, targetsByPlatform }
    })
  }

  function toggleMetric(platform: Platform, metricKey: MetricKey) {
    setDraft((prev) => {
      const current = prev.targetsByPlatform[platform] ?? []
      const exists = current.some((item) => item.metricKey === metricKey)
      const next = exists
        ? current.filter((item) => item.metricKey !== metricKey)
        : [...current, { metricKey, metricValue: 0 }]
      return {
        ...prev,
        targetsByPlatform: {
          ...prev.targetsByPlatform,
          [platform]: next,
        },
      }
    })
  }

  function setMetricValue(platform: Platform, metricKey: MetricKey, value: number) {
    setDraft((prev) => {
      const current = prev.targetsByPlatform[platform] ?? []
      return {
        ...prev,
        targetsByPlatform: {
          ...prev.targetsByPlatform,
          [platform]: current.map((item) =>
            item.metricKey === metricKey ? { ...item, metricValue: value } : item,
          ),
        },
      }
    })
  }

  async function handleSubmit() {
    setError(null)
    if (!draft.title.trim()) {
      setError(t.planner.drawer.titleRequired)
      return
    }
    if (draft.platforms.length === 0) {
      setError(t.planner.drawer.platformsRequired)
      return
    }

    setBusy(true)
    try {
      if (mode === 'create') {
        await onCreate({
          contentGroupId: createId(),
          title: draft.title.trim(),
          platforms: draft.platforms,
          contentType: draft.contentType,
          status: draft.status,
          scheduledAt: draft.scheduledAt,
          publishedAt: draft.publishedAt,
          caption: draft.caption.trim() || undefined,
          hashtags: draft.hashtags,
          postUrl: draft.postUrl.trim() || undefined,
          notes: draft.notes.trim() || undefined,
          creatorId: draft.creatorId,
          campaignId: draft.campaignId,
          targetsByPlatform: draft.targetsByPlatform,
        })
      } else if (post) {
        const platform = draft.platforms[0] ?? post.platform
        const targets = draft.targetsByPlatform[platform] ?? []
        const primary = syncPrimaryTarget(targets)
        await onSave(post.id, {
          title: draft.title.trim(),
          platform,
          contentType: draft.contentType,
          status: draft.status,
          scheduledAt: draft.scheduledAt,
          publishedAt: draft.publishedAt,
          caption: draft.caption.trim() || undefined,
          hashtags: draft.hashtags,
          postUrl: draft.postUrl.trim() || undefined,
          notes: draft.notes.trim() || undefined,
          creatorId: draft.creatorId,
          campaignId: draft.campaignId,
          ...primary,
        })
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t.planner.save.error)
    } finally {
      setBusy(false)
    }
  }

  const dialogTitle =
    mode === 'create' ? t.planner.drawer.createTitle : t.planner.drawer.title

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        type="button"
        className="absolute inset-0 bg-foreground/20"
        aria-label={t.planner.drawer.close}
        onClick={onClose}
      />
      <aside
        className={cn(
          'relative z-10 flex h-full w-full max-w-xl flex-col border-l border-border bg-surface shadow-xl',
        )}
        role="dialog"
        aria-modal="true"
        aria-label={dialogTitle}
      >
        <div className="border-b border-border px-5 py-4">
          <h3 className="text-lg font-semibold text-foreground">{dialogTitle}</h3>
          <p className="mt-1 text-xs text-muted-foreground">{t.planner.drawer.targetsHint}</p>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 text-sm">
          <label className="block space-y-1">
            <span className="text-muted-foreground">{t.planner.drawer.titleField}</span>
            <input
              className="w-full rounded-[var(--radius)] border border-border bg-background px-3 py-2"
              value={draft.title}
              placeholder={t.planner.drawer.titlePlaceholder}
              onChange={(event) => setDraft((prev) => ({ ...prev, title: event.target.value }))}
            />
          </label>

          {mode === 'create' ? (
            <fieldset className="space-y-2">
              <legend className="text-muted-foreground">{t.planner.drawer.platforms}</legend>
              <div className="flex flex-wrap gap-3">
                {PLATFORMS.map((platform) => (
                  <label key={platform} className="inline-flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={draft.platforms.includes(platform)}
                      onChange={() => togglePlatform(platform)}
                    />
                    <span>{labelPlatform(t, platform)}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          ) : (
            <label className="block space-y-1">
              <span className="text-muted-foreground">{t.planner.drawer.platformSingle}</span>
              <select
                className="w-full rounded-[var(--radius)] border border-border bg-background px-3 py-2"
                value={draft.platforms[0]}
                onChange={(event) => {
                  const platform = event.target.value as Platform
                  setDraft((prev) => ({
                    ...prev,
                    platforms: [platform],
                    targetsByPlatform: {
                      [platform]: prev.targetsByPlatform[prev.platforms[0]] ?? [],
                    },
                  }))
                }}
              >
                {PLATFORMS.map((platform) => (
                  <option key={platform} value={platform}>
                    {labelPlatform(t, platform)}
                  </option>
                ))}
              </select>
            </label>
          )}

          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-muted-foreground">{t.planner.drawer.contentType}</span>
              <select
                className="w-full rounded-[var(--radius)] border border-border bg-background px-3 py-2"
                value={draft.contentType}
                onChange={(event) =>
                  setDraft((prev) => ({
                    ...prev,
                    contentType: event.target.value as ContentType,
                  }))
                }
              >
                {CONTENT_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {labelContentType(t, type)}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-muted-foreground">{t.planner.drawer.status}</span>
              <select
                className="w-full rounded-[var(--radius)] border border-border bg-background px-3 py-2"
                value={draft.status}
                onChange={(event) =>
                  setDraft((prev) => ({
                    ...prev,
                    status: event.target.value as PostStatus,
                  }))
                }
              >
                {POST_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {labelStatus(t, status)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-muted-foreground">{t.planner.drawer.scheduledAt}</span>
              <input
                type="datetime-local"
                className="w-full rounded-[var(--radius)] border border-border bg-background px-3 py-2"
                value={toDatetimeLocal(draft.scheduledAt)}
                onChange={(event) =>
                  setDraft((prev) => ({
                    ...prev,
                    scheduledAt: fromDatetimeLocal(event.target.value),
                  }))
                }
              />
            </label>
            <label className="block space-y-1">
              <span className="text-muted-foreground">{t.planner.drawer.publishedAt}</span>
              <input
                type="datetime-local"
                className="w-full rounded-[var(--radius)] border border-border bg-background px-3 py-2"
                value={toDatetimeLocal(draft.publishedAt)}
                onChange={(event) =>
                  setDraft((prev) => ({
                    ...prev,
                    publishedAt: fromDatetimeLocal(event.target.value),
                  }))
                }
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-muted-foreground">{t.planner.drawer.creator}</span>
              <select
                className="w-full rounded-[var(--radius)] border border-border bg-background px-3 py-2"
                value={draft.creatorId ?? ''}
                onChange={(event) =>
                  setDraft((prev) => ({
                    ...prev,
                    creatorId: event.target.value || undefined,
                  }))
                }
              >
                <option value="">{t.planner.unassigned}</option>
                {creators.map((creator) => (
                  <option key={creator.id} value={creator.id}>
                    {creator.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-muted-foreground">{t.planner.drawer.campaign}</span>
              <select
                className="w-full rounded-[var(--radius)] border border-border bg-background px-3 py-2"
                value={draft.campaignId ?? ''}
                onChange={(event) =>
                  setDraft((prev) => ({
                    ...prev,
                    campaignId: event.target.value || undefined,
                  }))
                }
              >
                <option value="">{t.planner.unassigned}</option>
                {campaigns.map((campaign) => (
                  <option key={campaign.id} value={campaign.id}>
                    {campaign.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-muted-foreground">{t.planner.drawer.caption}</span>
            <textarea
              className="min-h-24 w-full rounded-[var(--radius)] border border-border bg-background px-3 py-2"
              value={draft.caption}
              onChange={(event) => setDraft((prev) => ({ ...prev, caption: event.target.value }))}
            />
          </label>

          <label className="block space-y-1">
            <span className="text-muted-foreground">{t.planner.drawer.hashtags}</span>
            <input
              className="w-full rounded-[var(--radius)] border border-border bg-background px-3 py-2"
              value={draft.hashtags.join(', ')}
              onChange={(event) =>
                setDraft((prev) => ({
                  ...prev,
                  hashtags: event.target.value
                    .split(',')
                    .map((tag) => tag.trim())
                    .filter(Boolean),
                }))
              }
            />
          </label>

          <label className="block space-y-1">
            <span className="text-muted-foreground">{t.planner.drawer.postUrl}</span>
            <input
              className="w-full rounded-[var(--radius)] border border-border bg-background px-3 py-2"
              value={draft.postUrl}
              onChange={(event) => setDraft((prev) => ({ ...prev, postUrl: event.target.value }))}
            />
          </label>

          <section className="space-y-3 rounded-[var(--radius)] border border-border p-3">
            <h4 className="text-sm font-medium text-foreground">
              {t.planner.drawer.platformTargets}
            </h4>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {activePlatforms.map((platform) => {
                const selected = draft.targetsByPlatform[platform] ?? []
                return (
                  <div
                    key={platform}
                    className="space-y-2 rounded border border-border/70 bg-background p-2.5"
                  >
                    <p className="text-xs font-medium text-muted-foreground">
                      {labelPlatform(t, platform)}
                    </p>
                    <div className="space-y-1.5">
                      {METRIC_KEYS.map((metricKey) => {
                        const active = selected.find((item) => item.metricKey === metricKey)
                        return (
                          <div key={metricKey} className="flex items-center gap-1.5">
                            <label className="inline-flex min-w-0 flex-1 items-center gap-1.5">
                              <input
                                type="checkbox"
                                checked={Boolean(active)}
                                onChange={() => toggleMetric(platform, metricKey)}
                              />
                              <span className="truncate">{labelMetric(t, metricKey)}</span>
                            </label>
                            {active ? (
                              <input
                                type="number"
                                min={0}
                                className="w-16 shrink-0 rounded border border-border bg-surface px-1.5 py-0.5 text-xs"
                                value={active.metricValue}
                                onChange={(event) =>
                                  setMetricValue(
                                    platform,
                                    metricKey,
                                    event.target.value === '' ? 0 : Number(event.target.value),
                                  )
                                }
                              />
                            ) : null}
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>
          </section>

          <label className="block space-y-1">
            <span className="text-muted-foreground">{t.planner.drawer.notes}</span>
            <textarea
              className="min-h-20 w-full rounded-[var(--radius)] border border-border bg-background px-3 py-2"
              value={draft.notes}
              onChange={(event) => setDraft((prev) => ({ ...prev, notes: event.target.value }))}
            />
          </label>

          {error && <p className="text-sm text-danger">{error}</p>}
        </div>

        <div className="flex gap-2 border-t border-border px-5 py-4">
          <Button disabled={busy || !canSubmit} onClick={() => void handleSubmit()}>
            {mode === 'create' ? t.planner.drawer.create : t.planner.drawer.save}
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              // Closing create mode discards the draft and never writes posts.
              onClose()
            }}
          >
            {t.planner.drawer.close}
          </Button>
        </div>
      </aside>
    </div>
  )
}
