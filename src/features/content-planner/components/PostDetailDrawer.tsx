import { useState } from 'react'

import { Button } from '@/components/ui/button'
import type { Post } from '@/domain/entities'
import { METRIC_KEYS } from '@/domain/enums'
import { useLocale } from '@/i18n/useLocale'
import { cn } from '@/lib/utils'

interface PostDetailDrawerProps {
  post: Post | null
  open: boolean
  onClose: () => void
  onSave: (postId: string, patch: Partial<Post>) => Promise<void>
}

function draftFromPost(post: Post): Partial<Post> {
  return {
    caption: post.caption ?? '',
    notes: post.notes ?? '',
    postUrl: post.postUrl ?? '',
    hashtags: post.hashtags,
    targetMetricKey: post.targetMetricKey,
    targetMetricValue: post.targetMetricValue,
    scheduledAt: post.scheduledAt,
    publishedAt: post.publishedAt,
  }
}

export function PostDetailDrawer({ post, open, onClose, onSave }: PostDetailDrawerProps) {
  if (!open || !post) return null
  return <PostDetailDrawerForm key={post.id} post={post} onClose={onClose} onSave={onSave} />
}

function PostDetailDrawerForm({
  post,
  onClose,
  onSave,
}: {
  post: Post
  onClose: () => void
  onSave: (postId: string, patch: Partial<Post>) => Promise<void>
}) {
  const { t } = useLocale()
  const [draft, setDraft] = useState(() => draftFromPost(post))
  const [busy, setBusy] = useState(false)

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
          'relative z-10 flex h-full w-full max-w-md flex-col border-l border-border bg-surface shadow-xl',
        )}
        role="dialog"
        aria-modal="true"
        aria-label={t.planner.drawer.title}
      >
        <div className="border-b border-border px-5 py-4">
          <h3 className="text-lg font-semibold text-foreground">{t.planner.drawer.title}</h3>
          <p className="mt-1 truncate text-sm text-muted-foreground">{post.title}</p>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 text-sm">
          <label className="block space-y-1">
            <span className="text-muted-foreground">{t.planner.drawer.caption}</span>
            <textarea
              className="min-h-24 w-full rounded-[var(--radius)] border border-border bg-background px-3 py-2"
              value={String(draft.caption ?? '')}
              onChange={(event) => setDraft((prev) => ({ ...prev, caption: event.target.value }))}
            />
          </label>

          <label className="block space-y-1">
            <span className="text-muted-foreground">{t.planner.drawer.hashtags}</span>
            <input
              className="w-full rounded-[var(--radius)] border border-border bg-background px-3 py-2"
              value={(draft.hashtags ?? []).join(', ')}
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
              value={String(draft.postUrl ?? '')}
              onChange={(event) => setDraft((prev) => ({ ...prev, postUrl: event.target.value }))}
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-muted-foreground">{t.planner.drawer.targetKey}</span>
              <select
                className="w-full rounded-[var(--radius)] border border-border bg-background px-3 py-2"
                value={draft.targetMetricKey ?? ''}
                onChange={(event) =>
                  setDraft((prev) => ({
                    ...prev,
                    targetMetricKey: (event.target.value || undefined) as Post['targetMetricKey'],
                  }))
                }
              >
                <option value="">—</option>
                {METRIC_KEYS.map((key) => (
                  <option key={key} value={key}>
                    {key}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-muted-foreground">{t.planner.drawer.targetValue}</span>
              <input
                type="number"
                min={0}
                className="w-full rounded-[var(--radius)] border border-border bg-background px-3 py-2"
                value={draft.targetMetricValue ?? ''}
                onChange={(event) =>
                  setDraft((prev) => ({
                    ...prev,
                    targetMetricValue:
                      event.target.value === '' ? undefined : Number(event.target.value),
                  }))
                }
              />
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-muted-foreground">{t.planner.drawer.notes}</span>
            <textarea
              className="min-h-20 w-full rounded-[var(--radius)] border border-border bg-background px-3 py-2"
              value={String(draft.notes ?? '')}
              onChange={(event) => setDraft((prev) => ({ ...prev, notes: event.target.value }))}
            />
          </label>
        </div>

        <div className="flex gap-2 border-t border-border px-5 py-4">
          <Button
            disabled={busy}
            onClick={() => {
              setBusy(true)
              void onSave(post.id, {
                ...draft,
                postUrl: draft.postUrl ? String(draft.postUrl) : undefined,
                caption: draft.caption ? String(draft.caption) : undefined,
                notes: draft.notes ? String(draft.notes) : undefined,
              }).finally(() => setBusy(false))
            }}
          >
            {t.planner.drawer.save}
          </Button>
          <Button variant="ghost" onClick={onClose}>
            {t.planner.drawer.close}
          </Button>
        </div>
      </aside>
    </div>
  )
}
