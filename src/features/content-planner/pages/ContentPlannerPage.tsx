import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type ColumnOrderState,
  type ColumnSizingState,
  type RowSelectionState,
  type SortingState,
  type VisibilityState,
} from '@tanstack/react-table'
import { format, parseISO } from 'date-fns'
import { useMemo, useState } from 'react'

import { getLocalRepositories } from '@/app/services'
import { Button } from '@/components/ui/button'
import type { Campaign, Creator, Post } from '@/domain/entities'
import {
  CONTENT_TYPES,
  PLATFORMS,
  POST_STATUSES,
  type ContentType,
  type Platform,
  type PostStatus,
} from '@/domain/enums'
import { ImportExportDialog } from '@/features/content-planner/components/ImportExportDialog'
import {
  PostDetailDrawer,
  type CreatePostPayload,
  type SaveContentGroupPayload,
} from '@/features/content-planner/components/PostDetailDrawer'
import { PlatformMultiSelectCell } from '@/features/content-planner/components/PlatformMultiSelectCell'
import { TargetProgressGroup } from '@/features/content-planner/components/TargetProgressCell'
import {
  expandContentGroups,
  groupPlannerRows,
  type PlannerRow,
} from '@/features/content-planner/lib/groupPlannerRows'
import { persistActualMetrics } from '@/features/content-planner/lib/persistActualMetrics'
import { syncPrimaryTarget } from '@/features/content-planner/lib/targetSync'
import {
  applySavedView,
  type SavedViewId,
} from '@/features/content-planner/lib/savedViews'
import { buildWeeklySummary } from '@/features/content-planner/lib/weeklySummary'
import { createId } from '@/domain/ids'
import { useContentPlannerData } from '@/hooks/useContentPlannerData'
import { labelContentType, labelPlatform, labelStatus } from '@/i18n/enumLabels'
import { useLocale } from '@/i18n/useLocale'
import { cn } from '@/lib/utils'
import { usePlannerUiStore } from '@/stores/plannerUiStore'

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

export function ContentPlannerPage() {
  const { t } = useLocale()
  const data = useContentPlannerData()
  const ui = usePlannerUiStore()
  const [sorting, setSorting] = useState<SortingState>([{ id: 'scheduledAt', desc: false }])
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({})
  const [drawerMode, setDrawerMode] = useState<'closed' | 'create' | 'edit'>('closed')
  const [detailPostId, setDetailPostId] = useState<string | null>(null)
  const [importOpen, setImportOpen] = useState(false)

  const { creators, campaigns, snapshots, posts, weekStartDay } = data
  const creatorMap = useMemo(
    () => new Map(creators.map((creator) => [creator.id, creator] as const)),
    [creators],
  )
  const campaignMap = useMemo(
    () => new Map(campaigns.map((campaign) => [campaign.id, campaign] as const)),
    [campaigns],
  )
  const snapshotsByPost = useMemo(() => {
    const map = new Map<string, typeof snapshots>()
    for (const snapshot of snapshots) {
      const list = map.get(snapshot.postId) ?? []
      list.push(snapshot)
      map.set(snapshot.postId, list)
    }
    return map
  }, [snapshots])

  const filteredPosts = useMemo(() => {
    let next = applySavedView(posts, ui.savedView, weekStartDay)
    if (ui.platformFilter !== 'all') {
      next = next.filter((post) => post.platform === ui.platformFilter)
    }
    if (ui.statusFilter !== 'all') {
      next = next.filter((post) => post.status === ui.statusFilter)
    }
    if (ui.contentTypeFilter !== 'all') {
      next = next.filter((post) => post.contentType === ui.contentTypeFilter)
    }
    if (ui.search.trim()) {
      const needle = ui.search.trim().toLowerCase()
      next = next.filter((post) => {
        const creator = post.creatorId ? creatorMap.get(post.creatorId)?.name : ''
        const campaign = post.campaignId ? campaignMap.get(post.campaignId)?.name : ''
        return [post.title, post.caption ?? '', creator ?? '', campaign ?? '', ...post.hashtags]
          .join(' ')
          .toLowerCase()
          .includes(needle)
      })
    }
    return next
  }, [
    campaignMap,
    creatorMap,
    posts,
    weekStartDay,
    ui.contentTypeFilter,
    ui.platformFilter,
    ui.savedView,
    ui.search,
    ui.statusFilter,
  ])

  const plannerRows = useMemo(() => {
    const expanded = expandContentGroups(filteredPosts, posts)
    return groupPlannerRows(expanded, filteredPosts)
  }, [filteredPosts, posts])

  const weekly = useMemo(
    () => buildWeeklySummary(posts, snapshots, weekStartDay),
    [posts, snapshots, weekStartDay],
  )

  function resolveSelectedPostIds(rowIds: string[] = Object.keys(rowSelection).filter((id) => rowSelection[id])) {
    const byRowId = new Map(plannerRows.map((row) => [row.id, row] as const))
    return rowIds.flatMap((rowId) => byRowId.get(rowId)?.posts.map((post) => post.id) ?? [])
  }

  async function persistRowPatch(row: PlannerRow, patch: Partial<Post>) {
    ui.setSaveState('saving')
    try {
      const repos = getLocalRepositories()
      const ids = row.posts.map((post) => post.id)
      if (ids.length === 1) {
        await repos.posts.update(ids[0]!, patch)
      } else {
        await repos.posts.bulkUpdate(ids, patch)
      }
      ui.setSaveState('saved')
      await data.refresh()
      window.setTimeout(() => {
        if (usePlannerUiStore.getState().saveState === 'saved') {
          ui.setSaveState('idle')
        }
      }, 1200)
    } catch (error) {
      ui.setSaveState('error', error instanceof Error ? error.message : t.planner.save.error)
    }
  }

  /** Sync list-row platforms (add/remove sibling posts) like the detail drawer. */
  async function syncRowPlatforms(row: PlannerRow, platforms: Platform[]) {
    if (platforms.length === 0) return
    ui.setSaveState('saving')
    try {
      const repos = getLocalRepositories()
      const selected = new Set(platforms)
      const existingByPlatform = new Map(
        row.posts.map((post) => [post.platform, post] as const),
      )

      if (row.posts.length === 1 && platforms.length === 1) {
        const only = platforms[0]!
        if (only !== row.primary.platform) {
          await repos.posts.update(row.primary.id, { platform: only })
        }
        ui.setSaveState('saved')
        await data.refresh()
        window.setTimeout(() => {
          if (usePlannerUiStore.getState().saveState === 'saved') {
            ui.setSaveState('idle')
          }
        }, 1200)
        return
      }

      const needsGroup = platforms.length > 1 || row.posts.length > 1
      const contentGroupId =
        row.primary.contentGroupId ?? (needsGroup ? createId() : undefined)
      const template = row.primary

      for (const platform of platforms) {
        const existing = existingByPlatform.get(platform)
        if (existing) {
          if (contentGroupId && existing.contentGroupId !== contentGroupId) {
            await repos.posts.update(existing.id, { contentGroupId })
          }
          continue
        }
        await repos.posts.create({
          workspaceId: template.workspaceId,
          brandId: template.brandId,
          contentGroupId,
          title: template.title,
          platform,
          contentType: template.contentType,
          status: template.status,
          scheduledAt: template.scheduledAt,
          publishedAt: template.publishedAt,
          caption: template.caption,
          hashtags: [...template.hashtags],
          assetIds: [],
          assetLinks: [],
          postUrl: template.postUrl,
          notes: template.notes,
          creatorId: template.creatorId,
          campaignId: template.campaignId,
        })
      }

      const toDelete = row.posts
        .filter((post) => !selected.has(post.platform))
        .map((post) => post.id)
      if (toDelete.length > 0) {
        await repos.posts.softDelete(toDelete)
      }

      ui.setSaveState('saved')
      await data.refresh()
      window.setTimeout(() => {
        if (usePlannerUiStore.getState().saveState === 'saved') {
          ui.setSaveState('idle')
        }
      }, 1200)
    } catch (error) {
      ui.setSaveState('error', error instanceof Error ? error.message : t.planner.save.error)
    }
  }

  function handleAddContent() {
    setDetailPostId(null)
    setDrawerMode('create')
  }

  async function handleCreateContent(payload: CreatePostPayload) {
    if (!data.workspaceId || !data.brandId) return
    ui.setSaveState('saving')
    try {
      const repos = getLocalRepositories()
      for (const platform of payload.platforms) {
        const targets = payload.targetsByPlatform[platform] ?? []
        const primary = syncPrimaryTarget(targets)
        const created = await repos.posts.create({
          workspaceId: data.workspaceId,
          brandId: data.brandId,
          contentGroupId: payload.contentGroupId,
          title: payload.title,
          platform,
          contentType: payload.contentType,
          status: payload.status,
          scheduledAt: payload.scheduledAt,
          publishedAt: payload.publishedAt,
          caption: payload.caption,
          hashtags: payload.hashtags,
          assetIds: [],
          assetLinks: [],
          postUrl: payload.postUrl,
          notes: payload.notes,
          creatorId: payload.creatorId,
          campaignId: payload.campaignId,
          ...primary,
        })
        await persistActualMetrics(repos, {
          workspaceId: data.workspaceId,
          brandId: data.brandId,
          postId: created.id,
          platform,
          targets,
        })
      }
      ui.setSaveState('saved')
      await data.refresh()
      setDrawerMode('closed')
      setDetailPostId(null)
    } catch (error) {
      ui.setSaveState('error', error instanceof Error ? error.message : t.planner.save.error)
      throw error
    }
  }

  async function handleSaveContentGroup(payload: SaveContentGroupPayload) {
    if (!data.workspaceId || !data.brandId) return
    ui.setSaveState('saving')
    try {
      const repos = getLocalRepositories()
      const existingByPlatform = new Map(
        payload.existing.map((item) => [item.platform, item.id] as const),
      )
      const selected = new Set(payload.platforms)

      for (const platform of payload.platforms) {
        const targets = payload.targetsByPlatform[platform] ?? []
        const primary = syncPrimaryTarget(targets)
        const shared = {
          contentGroupId: payload.contentGroupId,
          title: payload.title,
          contentType: payload.contentType,
          status: payload.status,
          scheduledAt: payload.scheduledAt,
          publishedAt: payload.publishedAt,
          caption: payload.caption,
          hashtags: payload.hashtags,
          postUrl: payload.postUrl,
          notes: payload.notes,
          creatorId: payload.creatorId,
          campaignId: payload.campaignId,
          ...primary,
        }
        const existingId = existingByPlatform.get(platform)
        const postId = existingId
          ? (await repos.posts.update(existingId, shared)).id
          : (
              await repos.posts.create({
                workspaceId: data.workspaceId,
                brandId: data.brandId,
                platform,
                assetIds: [],
                assetLinks: [],
                ...shared,
              })
            ).id
        await persistActualMetrics(repos, {
          workspaceId: data.workspaceId,
          brandId: data.brandId,
          postId,
          platform,
          targets,
        })
      }

      const toDelete = payload.existing
        .filter((item) => !selected.has(item.platform))
        .map((item) => item.id)
      if (toDelete.length > 0) {
        await repos.posts.softDelete(toDelete)
      }

      ui.setSaveState('saved')
      await data.refresh()
      setDrawerMode('closed')
      setDetailPostId(null)
    } catch (error) {
      ui.setSaveState('error', error instanceof Error ? error.message : t.planner.save.error)
      throw error
    }
  }

  async function handleDuplicateRow(row: PlannerRow) {
    ui.setSaveState('saving')
    try {
      const repos = getLocalRepositories()
      const newGroupId = row.posts.length > 1 ? createId() : undefined
      for (const post of row.posts) {
        const duplicated = await repos.posts.duplicate(post.id)
        await repos.posts.update(duplicated.id, {
          contentGroupId: newGroupId,
        })
      }
      ui.setSaveState('saved')
      await data.refresh()
    } catch (error) {
      ui.setSaveState('error', error instanceof Error ? error.message : t.planner.save.error)
    }
  }

  async function handleSoftDelete(ids: string[]) {
    if (ids.length === 0) return
    if (!window.confirm(t.planner.bulk.confirmDelete)) return
    ui.setSaveState('saving')
    try {
      await getLocalRepositories().posts.softDelete(ids)
      ui.setUndoPostIds(ids)
      setRowSelection({})
      ui.setSaveState('saved')
      await data.refresh()
    } catch (error) {
      ui.setSaveState('error', error instanceof Error ? error.message : t.planner.save.error)
    }
  }

  async function handleUndo() {
    if (!ui.undoPostIds?.length) return
    ui.setSaveState('saving')
    try {
      await getLocalRepositories().posts.restore(ui.undoPostIds)
      ui.setUndoPostIds(null)
      ui.setSaveState('saved')
      await data.refresh()
    } catch (error) {
      ui.setSaveState('error', error instanceof Error ? error.message : t.planner.save.error)
    }
  }

  async function handleBulkStatus(status: PostStatus) {
    const ids = resolveSelectedPostIds()
    if (ids.length === 0) return
    ui.setSaveState('saving')
    try {
      await getLocalRepositories().posts.bulkUpdate(ids, { status })
      ui.setSaveState('saved')
      await data.refresh()
    } catch (error) {
      ui.setSaveState('error', error instanceof Error ? error.message : t.planner.save.error)
    }
  }

  const columns = useMemo<ColumnDef<PlannerRow>[]>(
    () => [
      {
        id: 'select',
        header: ({ table }) => (
          <input
            type="checkbox"
            checked={table.getIsAllPageRowsSelected()}
            onChange={table.getToggleAllPageRowsSelectedHandler()}
            aria-label="select all"
          />
        ),
        cell: ({ row }) => (
          <input
            type="checkbox"
            checked={row.getIsSelected()}
            onChange={row.getToggleSelectedHandler()}
            aria-label={`select ${row.original.primary.title}`}
          />
        ),
        size: 36,
        enableSorting: false,
      },
      {
        id: 'scheduledAt',
        accessorFn: (row) => row.primary.scheduledAt,
        header: t.planner.columns.scheduledAt,
        cell: ({ row }) => (
          <input
            type="datetime-local"
            className="w-full rounded border border-border bg-background px-1.5 py-1 text-xs"
            value={toDatetimeLocal(row.original.primary.scheduledAt)}
            onChange={(event) =>
              void persistRowPatch(row.original, {
                scheduledAt: fromDatetimeLocal(event.target.value),
              })
            }
          />
        ),
        size: 170,
      },
      {
        id: 'title',
        accessorFn: (row) => row.primary.title,
        header: t.planner.columns.title,
        cell: ({ row }) => (
          <EditableText
            value={row.original.primary.title}
            onCommit={(value) =>
              void persistRowPatch(row.original, {
                title: value || row.original.primary.title,
              })
            }
          />
        ),
        size: 200,
      },
      {
        id: 'platform',
        accessorFn: (row) => row.posts.map((post) => post.platform).join(','),
        header: t.planner.columns.platform,
        cell: ({ row }) => (
          <PlatformMultiSelectCell
            platforms={row.original.posts.map((post) => post.platform)}
            onCommit={(platforms) => void syncRowPlatforms(row.original, platforms)}
          />
        ),
        size: 120,
      },
      {
        id: 'contentType',
        accessorFn: (row) => row.primary.contentType,
        header: t.planner.columns.contentType,
        cell: ({ row }) => (
          <select
            className="w-full rounded border border-border bg-background px-1.5 py-1 text-xs"
            value={row.original.primary.contentType}
            onChange={(event) =>
              void persistRowPatch(row.original, {
                contentType: event.target.value as ContentType,
              })
            }
          >
            {CONTENT_TYPES.map((type) => (
              <option key={type} value={type}>
                {labelContentType(t, type)}
              </option>
            ))}
          </select>
        ),
        size: 130,
      },
      {
        id: 'status',
        accessorFn: (row) => row.primary.status,
        header: t.planner.columns.status,
        cell: ({ row }) => (
          <select
            className="w-full rounded border border-border bg-background px-1.5 py-1 text-xs"
            value={row.original.primary.status}
            onChange={(event) =>
              void persistRowPatch(row.original, {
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
        ),
        size: 120,
      },
      {
        id: 'publishedAt',
        accessorFn: (row) => row.primary.publishedAt,
        header: t.planner.columns.publishedAt,
        cell: ({ row }) => (
          <input
            type="datetime-local"
            className="w-full rounded border border-border bg-background px-1.5 py-1 text-xs"
            value={toDatetimeLocal(row.original.primary.publishedAt)}
            onChange={(event) =>
              void persistRowPatch(row.original, {
                publishedAt: fromDatetimeLocal(event.target.value),
              })
            }
          />
        ),
        size: 170,
      },
      {
        id: 'creatorId',
        accessorFn: (row) => row.primary.creatorId,
        header: t.planner.columns.creatorId,
        cell: ({ row }) => (
          <CreatorSelect
            creators={creators}
            value={row.original.primary.creatorId}
            unassignedLabel={t.planner.unassigned}
            onChange={(creatorId) => void persistRowPatch(row.original, { creatorId })}
          />
        ),
        size: 140,
      },
      {
        id: 'caption',
        accessorFn: (row) => row.primary.caption,
        header: t.planner.columns.caption,
        cell: ({ row }) => (
          <CollapsibleCaption
            value={row.original.primary.caption ?? ''}
            expandLabel={t.planner.expand}
            collapseLabel={t.planner.collapse}
            editLabel={t.planner.editCaption}
            onCommit={(value) =>
              void persistRowPatch(row.original, { caption: value || undefined })
            }
          />
        ),
        size: 260,
      },
      {
        id: 'campaignId',
        accessorFn: (row) => row.primary.campaignId,
        header: t.planner.columns.campaignId,
        cell: ({ row }) => (
          <CampaignSelect
            campaigns={campaigns}
            value={row.original.primary.campaignId}
            unassignedLabel={t.planner.unassigned}
            onChange={(campaignId) => void persistRowPatch(row.original, { campaignId })}
          />
        ),
        size: 140,
      },
      {
        id: 'targetProgress',
        header: t.planner.columns.targetProgress,
        cell: ({ row }) => (
          <TargetProgressGroup
            posts={row.original.posts}
            snapshotsByPost={snapshotsByPost}
            showPlatformLabels={row.original.posts.length > 1}
          />
        ),
        enableSorting: false,
        size: 400,
        minSize: 380,
      },
      {
        id: 'actions',
        header: t.planner.columns.actions,
        cell: ({ row }) => (
          <div className="flex flex-wrap gap-1">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setDetailPostId(row.original.primary.id)
                setDrawerMode('edit')
              }}
            >
              {t.planner.actions.open}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => void handleDuplicateRow(row.original)}
            >
              {t.planner.actions.duplicate}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                void handleSoftDelete(row.original.posts.map((post) => post.id))
              }
            >
              {t.planner.actions.delete}
            </Button>
          </div>
        ),
        enableSorting: false,
        size: 200,
      },
      {
        id: 'updatedAt',
        accessorFn: (row) => row.primary.updatedAt,
        header: 'updatedAt',
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps -- handlers close over latest ui/data via store/hooks
    [campaigns, creators, snapshotsByPost, t],
  )

  const columnSizing = useMemo<ColumnSizingState>(() => {
    const sizing = { ...(ui.columnSizing as ColumnSizingState) }
    const current = sizing.targetProgress
    // Keep room for ~3 metric chips (e.g. 触达 · 曝光 · 点赞) without ellipsis.
    if (typeof current !== 'number' || current < 400) {
      sizing.targetProgress = 400
    }
    return sizing
  }, [ui.columnSizing])

  const table = useReactTable({
    data: plannerRows,
    columns,
    state: {
      sorting,
      rowSelection,
      columnVisibility: ui.columnVisibility as VisibilityState,
      columnOrder: ui.columnOrder as ColumnOrderState,
      columnSizing,
    },
    enableRowSelection: true,
    onRowSelectionChange: setRowSelection,
    onSortingChange: setSorting,
    onColumnVisibilityChange: (updater) => {
      const next =
        typeof updater === 'function'
          ? updater(ui.columnVisibility as VisibilityState)
          : updater
      ui.setColumnVisibility(next as Record<string, boolean>)
    },
    onColumnOrderChange: (updater) => {
      const next =
        typeof updater === 'function' ? updater(ui.columnOrder as ColumnOrderState) : updater
      ui.setColumnOrder(next)
    },
    onColumnSizingChange: (updater) => {
      const next =
        typeof updater === 'function' ? updater(ui.columnSizing as ColumnSizingState) : updater
      ui.setColumnSizing(next)
    },
    columnResizeMode: 'onChange',
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getRowId: (row) => row.id,
    initialState: {
      columnVisibility: { updatedAt: false },
    },
  })

  const selectedCount = Object.values(rowSelection).filter(Boolean).length
  const detailPost = data.posts.find((post) => post.id === detailPostId) ?? null
  const detailGroupPosts = useMemo(() => {
    if (!detailPost) return []
    if (detailPost.contentGroupId) {
      return posts.filter((post) => post.contentGroupId === detailPost.contentGroupId)
    }
    return [detailPost]
  }, [detailPost, posts])

  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-foreground">
            {t.pages.contentPlanner.title}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {t.pages.contentPlanner.description}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">
            {ui.saveState === 'saving'
              ? t.planner.save.saving
              : ui.saveState === 'saved'
                ? t.planner.save.saved
                : ui.saveState === 'error'
                  ? `${t.planner.save.error}${ui.saveError ? `: ${ui.saveError}` : ''}`
                  : null}
          </span>
          {ui.undoPostIds?.length ? (
            <Button variant="outline" size="sm" onClick={() => void handleUndo()}>
              {t.planner.actions.undo}
            </Button>
          ) : null}
          <Button variant="outline" onClick={() => setImportOpen(true)}>
            {t.planner.importExport}
          </Button>
          <Button onClick={handleAddContent}>{t.planner.addContent}</Button>
        </div>
      </header>

      <div className="grid gap-3 rounded-[var(--radius)] border border-border bg-surface p-4 sm:grid-cols-2 lg:grid-cols-6">
        <SummaryStat label={t.planner.weekly.title} value="" />
        <SummaryStat label={t.planner.weekly.planned} value={String(weekly.plannedCount)} />
        <SummaryStat label={t.planner.weekly.published} value={String(weekly.publishedCount)} />
        <SummaryStat
          label={t.planner.weekly.views}
          value={weekly.views === null ? '—' : String(weekly.views)}
        />
        <SummaryStat
          label={t.planner.weekly.reach}
          value={weekly.reach === null ? '—' : String(weekly.reach)}
        />
        <SummaryStat
          label={t.planner.weekly.rate}
          value={
            weekly.weightedEngagementRate === null
              ? '—'
              : `${weekly.weightedEngagementRate.toFixed(1)}%`
          }
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {(Object.keys(t.planner.views) as SavedViewId[]).map((view) => (
          <Button
            key={view}
            size="sm"
            variant={ui.savedView === view ? 'default' : 'outline'}
            onClick={() => ui.setSavedView(view)}
          >
            {t.planner.views[view]}
          </Button>
        ))}
        <input
          className="min-w-[200px] flex-1 rounded-[var(--radius)] border border-border bg-background px-3 py-1.5 text-sm"
          placeholder={t.planner.searchPlaceholder}
          value={ui.search}
          onChange={(event) => ui.setSearch(event.target.value)}
        />
        <FilterSelect
          label={t.planner.filters.platform}
          value={ui.platformFilter}
          onChange={(value) => ui.setPlatformFilter(value as Platform | 'all')}
          options={['all', ...PLATFORMS]}
          allLabel={t.planner.filters.all}
          getLabel={(value) =>
            value === 'all' ? t.planner.filters.all : labelPlatform(t, value as Platform)
          }
        />
        <FilterSelect
          label={t.planner.filters.status}
          value={ui.statusFilter}
          onChange={(value) => ui.setStatusFilter(value as PostStatus | 'all')}
          options={['all', ...POST_STATUSES]}
          allLabel={t.planner.filters.all}
          getLabel={(value) =>
            value === 'all' ? t.planner.filters.all : labelStatus(t, value as PostStatus)
          }
        />
        <FilterSelect
          label={t.planner.filters.contentType}
          value={ui.contentTypeFilter}
          onChange={(value) => ui.setContentTypeFilter(value as ContentType | 'all')}
          options={['all', ...CONTENT_TYPES]}
          allLabel={t.planner.filters.all}
          getLabel={(value) =>
            value === 'all' ? t.planner.filters.all : labelContentType(t, value as ContentType)
          }
        />
      </div>

      {selectedCount > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-[var(--radius)] border border-border bg-surface-muted px-3 py-2 text-sm">
          <span>
            {t.planner.bulk.selected}: {selectedCount}
          </span>
          <select
            className="rounded border border-border bg-background px-2 py-1 text-xs"
            defaultValue=""
            onChange={(event) => {
              if (!event.target.value) return
              void handleBulkStatus(event.target.value as PostStatus)
              event.target.value = ''
            }}
          >
            <option value="">{t.planner.bulk.setStatus}</option>
            {POST_STATUSES.map((status) => (
              <option key={status} value={status}>
                {labelStatus(t, status)}
              </option>
            ))}
          </select>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              void handleSoftDelete(resolveSelectedPostIds())
            }
          >
            {t.planner.bulk.delete}
          </Button>
        </div>
      )}

      <div className="overflow-auto rounded-[var(--radius)] border border-border bg-surface">
        {data.status === 'loading' ? (
          <p className="p-6 text-sm text-muted-foreground">{t.loadingWorkspace}</p>
        ) : data.status === 'error' ? (
          <p className="p-6 text-sm text-danger">{data.error}</p>
        ) : plannerRows.length === 0 ? (
          <p className="p-6 text-sm text-muted-foreground">{t.planner.empty}</p>
        ) : (
          <table className="min-w-full border-collapse text-sm">
            <thead className="bg-surface-muted/70 text-left text-xs text-muted-foreground">
              {table.getHeaderGroups().map((headerGroup) => (
                <tr key={headerGroup.id}>
                  {headerGroup.headers.map((header) => (
                    <th
                      key={header.id}
                      className="relative border-b border-border px-2 py-2 font-medium"
                      style={{ width: header.getSize() }}
                    >
                      {header.isPlaceholder ? null : (
                        <button
                          type="button"
                          className={cn(
                            header.column.getCanSort() && 'cursor-pointer select-none',
                          )}
                          onClick={header.column.getToggleSortingHandler()}
                        >
                          {flexRender(header.column.columnDef.header, header.getContext())}
                        </button>
                      )}
                      {header.column.getCanResize() && (
                        <div
                          onMouseDown={header.getResizeHandler()}
                          onTouchStart={header.getResizeHandler()}
                          className="absolute top-0 right-0 h-full w-1 cursor-col-resize bg-transparent hover:bg-brand/40"
                        />
                      )}
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody>
              {table.getRowModel().rows.map((row) => (
                <tr key={row.id} className="border-b border-border/70 hover:bg-surface-muted/40">
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id} className="px-2 py-1.5 align-top" style={{ width: cell.column.getSize() }}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
        {table.getAllLeafColumns().map((column) => {
          if (column.id === 'updatedAt') return null
          return (
            <label key={column.id} className="inline-flex items-center gap-1">
              <input
                type="checkbox"
                checked={column.getIsVisible()}
                onChange={column.getToggleVisibilityHandler()}
              />
              {typeof column.columnDef.header === 'string'
                ? column.columnDef.header
                : column.id}
            </label>
          )
        })}
      </div>

      <PostDetailDrawer
        mode={drawerMode === 'create' ? 'create' : 'edit'}
        open={drawerMode !== 'closed'}
        post={detailPost}
        groupPosts={detailGroupPosts}
        snapshotsByPost={snapshotsByPost}
        creators={creators}
        campaigns={campaigns}
        onClose={() => {
          setDrawerMode('closed')
          setDetailPostId(null)
        }}
        onCreate={handleCreateContent}
        onSave={handleSaveContentGroup}
      />

      {data.workspaceId && data.brandId ? (
        <ImportExportDialog
          open={importOpen}
          onClose={() => setImportOpen(false)}
          workspaceId={data.workspaceId}
          brandId={data.brandId}
          exportPosts={expandContentGroups(filteredPosts, posts)}
          existingPosts={posts}
          creators={creators}
          campaigns={campaigns}
          snapshots={snapshots}
          onImported={async () => {
            await data.refresh()
          }}
        />
      ) : null}
    </section>
  )
}

function SummaryStat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      {value ? <p className="mt-1 text-sm font-semibold tabular-nums text-foreground">{value}</p> : null}
    </div>
  )
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
  allLabel,
  getLabel,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  options: readonly string[]
  allLabel: string
  getLabel?: (value: string) => string
}) {
  return (
    <label className="flex items-center gap-1 text-xs text-muted-foreground">
      <span>{label}</span>
      <select
        className="rounded border border-border bg-background px-2 py-1 text-foreground"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {getLabel
              ? getLabel(option)
              : option === 'all'
                ? allLabel
                : option}
          </option>
        ))}
      </select>
    </label>
  )
}

function EditableText({
  value,
  onCommit,
}: {
  value: string
  onCommit: (value: string) => void
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(value)

  if (!editing) {
    return (
      <button
        type="button"
        className="block w-full truncate text-left font-medium text-foreground"
        onClick={() => {
          setDraft(value)
          setEditing(true)
        }}
      >
        {value || '—'}
      </button>
    )
  }

  return (
    <input
      autoFocus
      className="w-full rounded border border-brand bg-background px-1.5 py-1 text-sm"
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => {
        setEditing(false)
        if (draft !== value) onCommit(draft)
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.currentTarget.blur()
        }
        if (event.key === 'Escape') {
          setDraft(value)
          setEditing(false)
        }
      }}
    />
  )
}

function CollapsibleCaption({
  value,
  onCommit,
  expandLabel,
  collapseLabel,
  editLabel,
}: {
  value: string
  onCommit: (value: string) => void
  expandLabel: string
  collapseLabel: string
  editLabel: string
}) {
  const [expanded, setExpanded] = useState(false)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(value)
  const longEnough = value.trim().length > 48

  if (editing) {
    return (
      <textarea
        autoFocus
        rows={3}
        className="w-full max-w-[260px] rounded border border-brand bg-background px-1.5 py-1 text-xs leading-5"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => {
          setEditing(false)
          if (draft !== value) onCommit(draft)
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            setDraft(value)
            setEditing(false)
          }
        }}
      />
    )
  }

  return (
    <div className="max-w-[260px]">
      <p
        className={cn(
          'whitespace-pre-wrap break-words text-xs leading-5 text-foreground',
          expanded ? '' : 'line-clamp-2',
        )}
      >
        {value.trim() ? value : '—'}
      </p>
      <div className="mt-1 flex flex-wrap gap-2">
        {longEnough ? (
          <button
            type="button"
            className="text-[11px] text-brand hover:underline"
            onClick={() => setExpanded((open) => !open)}
          >
            {expanded ? collapseLabel : expandLabel}
          </button>
        ) : null}
        <button
          type="button"
          className="text-[11px] text-muted-foreground hover:text-foreground hover:underline"
          onClick={() => {
            setDraft(value)
            setEditing(true)
          }}
        >
          {editLabel}
        </button>
      </div>
    </div>
  )
}

function CreatorSelect({
  creators,
  value,
  onChange,
  unassignedLabel,
}: {
  creators: Creator[]
  value?: string
  onChange: (creatorId: string | undefined) => void
  unassignedLabel: string
}) {
  return (
    <select
      className="w-full rounded border border-border bg-background px-1.5 py-1 text-xs"
      value={value ?? ''}
      onChange={(event) => onChange(event.target.value || undefined)}
    >
      <option value="">{unassignedLabel}</option>
      {creators.map((creator) => (
        <option key={creator.id} value={creator.id}>
          {creator.name}
        </option>
      ))}
    </select>
  )
}

function CampaignSelect({
  campaigns,
  value,
  onChange,
  unassignedLabel,
}: {
  campaigns: Campaign[]
  value?: string
  onChange: (campaignId: string | undefined) => void
  unassignedLabel: string
}) {
  return (
    <select
      className="w-full rounded border border-border bg-background px-1.5 py-1 text-xs"
      value={value ?? ''}
      onChange={(event) => onChange(event.target.value || undefined)}
    >
      <option value="">{unassignedLabel}</option>
      {campaigns.map((campaign) => (
        <option key={campaign.id} value={campaign.id}>
          {campaign.name}
        </option>
      ))}
    </select>
  )
}
