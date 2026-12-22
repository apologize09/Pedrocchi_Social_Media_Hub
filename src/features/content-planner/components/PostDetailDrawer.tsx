import { useMemo, useRef, useState } from 'react'

import { Button } from '@/components/ui/button'
import type { Campaign, Creator, MetricSnapshot, Post } from '@/domain/entities'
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
import { latestMetricValue } from '@/domain/metrics/progress'
import { datetimeLocalToIso, isoToDatetimeLocal } from '@/domain/time/zoned'
import { type PlatformTargetDraft } from '@/features/content-planner/lib/targetSync'
import { createId } from '@/domain/ids'
import {
  labelContentType,
  labelMetric,
  labelPlatform,
  labelStatus,
} from '@/i18n/enumLabels'
import { useLocale } from '@/i18n/useLocale'
import { useEscapeKey } from '@/lib/useEscapeKey'
import { useFocusTrap } from '@/lib/useFocusTrap'
import { cn } from '@/lib/utils'

export type { PlatformTargetDraft }

export type PlatformPublishDraft = {
  status: PostStatus
  scheduledAt?: string
  publishedAt?: string
  postUrl: string
}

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
  /** Targets keyed by selected platform (create and edit). */
  targetsByPlatform: Partial<Record<Platform, PlatformTargetDraft[]>>
  /** Status, dates, and URL keyed by platform when editing a content group. */
  fieldsByPlatform: Partial<Record<Platform, PlatformPublishDraft>>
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

export type SaveContentGroupPayload = {
  contentGroupId: string
  existing: Array<{ id: string; platform: Platform }>
  title: string
  platforms: Platform[]
  contentType: ContentType
  caption?: string
  hashtags: string[]
  notes?: string
  creatorId?: string
  campaignId?: string
  targetsByPlatform: Partial<Record<Platform, PlatformTargetDraft[]>>
  fieldsByPlatform: Partial<Record<Platform, PlatformPublishDraft>>
}

interface PostDetailDrawerProps {
  mode: 'create' | 'edit'
  open: boolean
  post: Post | null
  /** Sibling posts in the same content group (including the opened post). */
  groupPosts?: Post[]
  /** Snapshots keyed by post id — used to preload actual / completed values. */
  snapshotsByPost?: Map<string, MetricSnapshot[]>
  creators: Creator[]
  campaigns: Campaign[]
  timezone: string
  onClose: () => void
  onCreate: (payload: CreatePostPayload) => Promise<void>
  onSave: (payload: SaveContentGroupPayload) => Promise<void>
}

function publishFieldsFromPost(
  post: Pick<Post, 'status' | 'scheduledAt' | 'publishedAt' | 'postUrl'>,
): PlatformPublishDraft {
  return {
    status: post.status,
    scheduledAt: post.scheduledAt,
    publishedAt: post.publishedAt,
    postUrl: post.postUrl ?? '',
  }
}

function targetsFromPost(
  post: Post,
  snapshots: MetricSnapshot[] = [],
): PlatformTargetDraft[] {
  const withActual = (
    metricKey: MetricKey,
    metricValue: number,
  ): PlatformTargetDraft => ({
    metricKey,
    metricValue,
    actualValue: latestMetricValue(snapshots, metricKey),
  })

  if (post.targetMetrics && post.targetMetrics.length > 0) {
    return post.targetMetrics.map((item) => withActual(item.metricKey, item.metricValue))
  }
  if (post.targetMetricKey !== undefined && post.targetMetricValue !== undefined) {
    return [withActual(post.targetMetricKey, post.targetMetricValue)]
  }
  return []
}

function draftFromPost(
  post: Post,
  groupPosts: Post[],
  snapshotsByPost: Map<string, MetricSnapshot[]>,
): PostFormDraft {
  const siblings = groupPosts.length > 0 ? groupPosts : [post]
  const platforms = siblings.map((item) => item.platform)
  const targetsByPlatform: Partial<Record<Platform, PlatformTargetDraft[]>> = {}
  const fieldsByPlatform: Partial<Record<Platform, PlatformPublishDraft>> = {}
  for (const item of siblings) {
    targetsByPlatform[item.platform] = targetsFromPost(
      item,
      snapshotsByPost.get(item.id) ?? [],
    )
    fieldsByPlatform[item.platform] = publishFieldsFromPost(item)
  }
  return {
    title: post.title,
    platforms,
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
    targetsByPlatform,
    fieldsByPlatform,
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
    fieldsByPlatform: {},
  }
}

export function PostDetailDrawer({
  mode,
  open,
  post,
  groupPosts = [],
  snapshotsByPost = new Map(),
  creators,
  campaigns,
  timezone,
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
      groupPosts={groupPosts}
      snapshotsByPost={snapshotsByPost}
      creators={creators}
      campaigns={campaigns}
      timezone={timezone}
      onClose={onClose}
      onCreate={onCreate}
      onSave={onSave}
    />
  )
}

function PostDetailDrawerForm({
  mode,
  post,
  groupPosts,
  snapshotsByPost,
  creators,
  campaigns,
  timezone,
  onClose,
  onCreate,
  onSave,
}: {
  mode: 'create' | 'edit'
  post: Post | null
  groupPosts: Post[]
  snapshotsByPost: Map<string, MetricSnapshot[]>
  creators: Creator[]
  campaigns: Campaign[]
  timezone: string
  onClose: () => void
  onCreate: (payload: CreatePostPayload) => Promise<void>
  onSave: (payload: SaveContentGroupPayload) => Promise<void>
}) {
  const { t } = useLocale()
  const panelRef = useRef<HTMLElement>(null)
  const [draft, setDraft] = useState<PostFormDraft>(() =>
    mode === 'edit' && post
      ? draftFromPost(post, groupPosts, snapshotsByPost)
      : emptyDraft(),
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useFocusTrap(true, panelRef)
  useEscapeKey(true, onClose)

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
      const fieldsByPlatform = { ...prev.fieldsByPlatform }
      if (!exists && !targetsByPlatform[platform]) {
        targetsByPlatform[platform] = []
      }
      if (!exists && !fieldsByPlatform[platform]) {
        const source =
          (post && fieldsByPlatform[post.platform]) ||
          Object.values(fieldsByPlatform)[0] ||
          publishFieldsFromPost({
            status: prev.status,
            scheduledAt: prev.scheduledAt,
            publishedAt: prev.publishedAt,
            postUrl: prev.postUrl,
          })
        fieldsByPlatform[platform] = {
          status: source.status,
          scheduledAt: source.scheduledAt,
          publishedAt: source.publishedAt,
          postUrl: '',
        }
      }
      if (exists) {
        delete targetsByPlatform[platform]
        delete fieldsByPlatform[platform]
      }
      return { ...prev, platforms, targetsByPlatform, fieldsByPlatform }
    })
  }

  function updatePlatformFields(
    platform: Platform,
    patch: Partial<PlatformPublishDraft>,
  ) {
    setDraft((prev) => ({
      ...prev,
      fieldsByPlatform: {
        ...prev.fieldsByPlatform,
        [platform]: {
          status: prev.fieldsByPlatform[platform]?.status ?? prev.status,
          scheduledAt: prev.fieldsByPlatform[platform]?.scheduledAt ?? prev.scheduledAt,
          publishedAt: prev.fieldsByPlatform[platform]?.publishedAt ?? prev.publishedAt,
          postUrl: prev.fieldsByPlatform[platform]?.postUrl ?? prev.postUrl,
          ...patch,
        },
      },
    }))
  }

  function toggleMetric(platform: Platform, metricKey: MetricKey) {
    setDraft((prev) => {
      const current = prev.targetsByPlatform[platform] ?? []
      const exists = current.some((item) => item.metricKey === metricKey)
      const next = exists
        ? current.filter((item) => item.metricKey !== metricKey)
        : [...current, { metricKey, metricValue: 0, actualValue: null }]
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

  function setActualValue(platform: Platform, metricKey: MetricKey, value: number | null) {
    setDraft((prev) => {
      const current = prev.targetsByPlatform[platform] ?? []
      return {
        ...prev,
        targetsByPlatform: {
          ...prev.targetsByPlatform,
          [platform]: current.map((item) =>
            item.metricKey === metricKey ? { ...item, actualValue: value } : item,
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
        const siblings = groupPosts.length > 0 ? groupPosts : [post]
        const fieldsByPlatform: Partial<Record<Platform, PlatformPublishDraft>> = {}
        for (const platform of draft.platforms) {
          const fields = draft.fieldsByPlatform[platform]
          fieldsByPlatform[platform] = {
            status: fields?.status ?? draft.status,
            scheduledAt: fields?.scheduledAt ?? draft.scheduledAt,
            publishedAt: fields?.publishedAt ?? draft.publishedAt,
            postUrl: (fields?.postUrl ?? draft.postUrl).trim(),
          }
        }
        await onSave({
          contentGroupId: post.contentGroupId ?? createId(),
          existing: siblings.map((item) => ({ id: item.id, platform: item.platform })),
          title: draft.title.trim(),
          platforms: draft.platforms,
          contentType: draft.contentType,
          caption: draft.caption.trim() || undefined,
          hashtags: draft.hashtags,
          notes: draft.notes.trim() || undefined,
          creatorId: draft.creatorId,
          campaignId: draft.campaignId,
          targetsByPlatform: draft.targetsByPlatform,
          fieldsByPlatform,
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
        ref={panelRef}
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

          {mode === 'create' ? (
            <>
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
                    value={isoToDatetimeLocal(draft.scheduledAt, timezone)}
                    onChange={(event) =>
                      setDraft((prev) => ({
                        ...prev,
                        scheduledAt: datetimeLocalToIso(event.target.value, timezone),
                      }))
                    }
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-muted-foreground">{t.planner.drawer.publishedAt}</span>
                  <input
                    type="datetime-local"
                    className="w-full rounded-[var(--radius)] border border-border bg-background px-3 py-2"
                    value={isoToDatetimeLocal(draft.publishedAt, timezone)}
                    onChange={(event) =>
                      setDraft((prev) => ({
                        ...prev,
                        publishedAt: datetimeLocalToIso(event.target.value, timezone),
                      }))
                    }
                  />
                </label>
              </div>
            </>
          ) : (
            <>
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

              <section className="space-y-3 rounded-[var(--radius)] border border-border p-3">
                <h4 className="text-sm font-medium text-foreground">
                  {t.planner.drawer.platformFields}
                </h4>
                <p className="text-[11px] text-muted-foreground">
                  {t.planner.drawer.platformFieldsHint}
                </p>
                <div className="space-y-3">
                  {activePlatforms.map((platform) => {
                    const fields = draft.fieldsByPlatform[platform]
                    const platformLabel = labelPlatform(t, platform)
                    return (
                      <div
                        key={platform}
                        className="space-y-2 rounded border border-border/70 bg-background p-2.5"
                      >
                        <p className="text-xs font-medium text-muted-foreground">
                          {platformLabel}
                        </p>
                        <div className="grid grid-cols-2 gap-2">
                          <label className="block space-y-1">
                            <span className="text-muted-foreground">{t.planner.drawer.status}</span>
                            <select
                              aria-label={`${platformLabel} ${t.planner.drawer.status}`}
                              className="w-full rounded-[var(--radius)] border border-border bg-surface px-3 py-2"
                              value={fields?.status ?? draft.status}
                              onChange={(event) =>
                                updatePlatformFields(platform, {
                                  status: event.target.value as PostStatus,
                                })
                              }
                            >
                              {POST_STATUSES.map((status) => (
                                <option key={status} value={status}>
                                  {labelStatus(t, status)}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="block space-y-1">
                            <span className="text-muted-foreground">{t.planner.drawer.postUrl}</span>
                            <input
                              aria-label={`${platformLabel} ${t.planner.drawer.postUrl}`}
                              className="w-full rounded-[var(--radius)] border border-border bg-surface px-3 py-2"
                              value={fields?.postUrl ?? ''}
                              onChange={(event) =>
                                updatePlatformFields(platform, { postUrl: event.target.value })
                              }
                            />
                          </label>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <label className="block space-y-1">
                            <span className="text-muted-foreground">
                              {t.planner.drawer.scheduledAt}
                            </span>
                            <input
                              type="datetime-local"
                              aria-label={`${platformLabel} ${t.planner.drawer.scheduledAt}`}
                              className="w-full rounded-[var(--radius)] border border-border bg-surface px-3 py-2"
                              value={isoToDatetimeLocal(fields?.scheduledAt, timezone)}
                              onChange={(event) =>
                                updatePlatformFields(platform, {
                                  scheduledAt: datetimeLocalToIso(event.target.value, timezone),
                                })
                              }
                            />
                          </label>
                          <label className="block space-y-1">
                            <span className="text-muted-foreground">
                              {t.planner.drawer.publishedAt}
                            </span>
                            <input
                              type="datetime-local"
                              aria-label={`${platformLabel} ${t.planner.drawer.publishedAt}`}
                              className="w-full rounded-[var(--radius)] border border-border bg-surface px-3 py-2"
                              value={isoToDatetimeLocal(fields?.publishedAt, timezone)}
                              onChange={(event) =>
                                updatePlatformFields(platform, {
                                  publishedAt: datetimeLocalToIso(event.target.value, timezone),
                                })
                              }
                            />
                          </label>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </section>
            </>
          )}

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

          {mode === 'create' ? (
            <label className="block space-y-1">
              <span className="text-muted-foreground">{t.planner.drawer.postUrl}</span>
              <input
                className="w-full rounded-[var(--radius)] border border-border bg-background px-3 py-2"
                value={draft.postUrl}
                onChange={(event) =>
                  setDraft((prev) => ({ ...prev, postUrl: event.target.value }))
                }
              />
            </label>
          ) : null}

          <section className="space-y-3 rounded-[var(--radius)] border border-border p-3">
            <h4 className="text-sm font-medium text-foreground">
              {t.planner.drawer.platformTargets}
            </h4>
            <p className="text-[11px] text-muted-foreground">{t.planner.drawer.actualHint}</p>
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
                    <div className="space-y-2">
                      {METRIC_KEYS.map((metricKey) => {
                        const active = selected.find((item) => item.metricKey === metricKey)
                        return (
                          <div key={metricKey} className="space-y-1">
                            <label className="inline-flex min-w-0 items-center gap-1.5">
                              <input
                                type="checkbox"
                                checked={Boolean(active)}
                                onChange={() => toggleMetric(platform, metricKey)}
                              />
                              <span className="truncate text-xs">{labelMetric(t, metricKey)}</span>
                            </label>
                            {active ? (
                              <div className="ml-5 flex flex-wrap items-center gap-2">
                                <label className="inline-flex items-center gap-1">
                                  <span className="text-[10px] text-muted-foreground">
                                    {t.planner.drawer.targetValue}
                                  </span>
                                  <input
                                    type="number"
                                    min={0}
                                    aria-label={`${labelPlatform(t, platform)} ${labelMetric(t, metricKey)} ${t.planner.drawer.targetValue}`}
                                    className="w-16 shrink-0 rounded border border-border bg-surface px-1.5 py-0.5 text-xs"
                                    value={active.metricValue}
                                    onChange={(event) =>
                                      setMetricValue(
                                        platform,
                                        metricKey,
                                        event.target.value === ''
                                          ? 0
                                          : Number(event.target.value),
                                      )
                                    }
                                  />
                                </label>
                                <label className="inline-flex items-center gap-1">
                                  <span className="text-[10px] text-muted-foreground">
                                    {t.planner.drawer.actualValue}
                                  </span>
                                  <input
                                    type="number"
                                    min={0}
                                    aria-label={`${labelPlatform(t, platform)} ${labelMetric(t, metricKey)} ${t.planner.drawer.actualValue}`}
                                    className="w-16 shrink-0 rounded border border-border bg-surface px-1.5 py-0.5 text-xs"
                                    value={active.actualValue ?? ''}
                                    placeholder="—"
                                    onChange={(event) =>
                                      setActualValue(
                                        platform,
                                        metricKey,
                                        event.target.value === ''
                                          ? null
                                          : Number(event.target.value),
                                      )
                                    }
                                  />
                                </label>
                              </div>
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
