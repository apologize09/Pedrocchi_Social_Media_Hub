import { create } from 'zustand'
import { persist } from 'zustand/middleware'

import type { ContentType, Platform, PostStatus } from '@/domain/enums'
import type { SavedViewId } from '@/features/content-planner/lib/savedViews'

export type SaveState = 'idle' | 'saving' | 'saved' | 'error'

interface PlannerUiState {
  savedView: SavedViewId
  search: string
  platformFilter: Platform | 'all'
  statusFilter: PostStatus | 'all'
  contentTypeFilter: ContentType | 'all'
  columnVisibility: Record<string, boolean>
  columnOrder: string[]
  columnSizing: Record<string, number>
  saveState: SaveState
  saveError: string | null
  undoPostIds: string[] | null
  setSavedView: (view: SavedViewId) => void
  setSearch: (search: string) => void
  setPlatformFilter: (platform: Platform | 'all') => void
  setStatusFilter: (status: PostStatus | 'all') => void
  setContentTypeFilter: (contentType: ContentType | 'all') => void
  setColumnVisibility: (visibility: Record<string, boolean>) => void
  setColumnOrder: (order: string[]) => void
  setColumnSizing: (sizing: Record<string, number>) => void
  setSaveState: (state: SaveState, error?: string | null) => void
  setUndoPostIds: (ids: string[] | null) => void
}

const defaultVisibility: Record<string, boolean> = {
  select: true,
  scheduledAt: true,
  title: true,
  platform: true,
  contentType: true,
  status: true,
  publishedAt: true,
  creatorId: true,
  campaignId: false,
  caption: true,
  targetProgress: true,
  actions: true,
  updatedAt: false,
}

const defaultOrder = [
  'select',
  'scheduledAt',
  'title',
  'platform',
  'contentType',
  'status',
  'publishedAt',
  'creatorId',
  'caption',
  'targetProgress',
  'actions',
  'campaignId',
  'updatedAt',
]

export const usePlannerUiStore = create<PlannerUiState>()(
  persist(
    (set) => ({
      savedView: 'all',
      search: '',
      platformFilter: 'all',
      statusFilter: 'all',
      contentTypeFilter: 'all',
      columnVisibility: defaultVisibility,
      columnOrder: defaultOrder,
      columnSizing: {},
      saveState: 'idle',
      saveError: null,
      undoPostIds: null,
      setSavedView: (savedView) => set({ savedView }),
      setSearch: (search) => set({ search }),
      setPlatformFilter: (platformFilter) => set({ platformFilter }),
      setStatusFilter: (statusFilter) => set({ statusFilter }),
      setContentTypeFilter: (contentTypeFilter) => set({ contentTypeFilter }),
      setColumnVisibility: (columnVisibility) => set({ columnVisibility }),
      setColumnOrder: (columnOrder) => set({ columnOrder }),
      setColumnSizing: (columnSizing) => set({ columnSizing }),
      setSaveState: (saveState, saveError = null) => set({ saveState, saveError }),
      setUndoPostIds: (undoPostIds) => set({ undoPostIds }),
    }),
    {
      name: 'pedrocchi.planner-ui.v4',
      partialize: (state) => ({
        savedView: state.savedView,
        columnVisibility: state.columnVisibility,
        columnOrder: state.columnOrder,
        columnSizing: state.columnSizing,
      }),
      migrate: (persisted) => {
        const state = (persisted ?? {}) as {
          savedView?: PlannerUiState['savedView']
          columnVisibility?: Record<string, boolean>
          columnOrder?: string[]
          columnSizing?: Record<string, number>
        }
        const sizing = { ...(state.columnSizing ?? {}) }
        // Rebalance defaults: narrower progress, roomier caption / type / status.
        sizing.targetProgress = 260
        if ((sizing.caption ?? 0) < 300) sizing.caption = 300
        if ((sizing.contentType ?? 0) < 150) sizing.contentType = 150
        if ((sizing.status ?? 0) < 140) sizing.status = 140
        return {
          savedView: state.savedView ?? 'all',
          columnVisibility: state.columnVisibility ?? defaultVisibility,
          columnOrder: state.columnOrder ?? defaultOrder,
          columnSizing: sizing,
        }
      },
      version: 4,
    },
  ),
)
