import { create } from 'zustand'
import { persist } from 'zustand/middleware'

import type {
  AnalyticsFilters,
  DatePreset,
  TrendGranularity,
} from '@/domain/metrics/aggregate'
import type { ContentType, MetricKey, Platform } from '@/domain/enums'

export type CreatorSortKey =
  | 'publishedCount'
  | 'views'
  | 'reach'
  | 'engagements'
  | 'weightedEngagementRateByReach'
  | 'averageViewsPerPost'
  | 'targetAchievement'

interface AnalyticsFilterState {
  preset: DatePreset
  customStart: string
  customEnd: string
  platform: Platform | 'all'
  contentType: ContentType | 'all'
  creatorId: string | 'all' | 'unassigned'
  campaignId: string | 'all' | 'unassigned'
  metricKey: MetricKey
  granularity: TrendGranularity
  minPublishedCount: number
  creatorSortBy: CreatorSortKey
  setPreset: (preset: DatePreset) => void
  setCustomRange: (start: string, end: string) => void
  setPlatform: (platform: Platform | 'all') => void
  setContentType: (contentType: ContentType | 'all') => void
  setCreatorId: (creatorId: string | 'all' | 'unassigned') => void
  setCampaignId: (campaignId: string | 'all' | 'unassigned') => void
  setMetricKey: (metricKey: MetricKey) => void
  setGranularity: (granularity: TrendGranularity) => void
  setMinPublishedCount: (count: number) => void
  setCreatorSortBy: (sortBy: CreatorSortKey) => void
  toFilters: () => AnalyticsFilters
}

export const useAnalyticsFilterStore = create<AnalyticsFilterState>()(
  persist(
    (set, get) => ({
      preset: 'last7',
      customStart: '',
      customEnd: '',
      platform: 'all',
      contentType: 'all',
      creatorId: 'all',
      campaignId: 'all',
      metricKey: 'views',
      granularity: 'day',
      minPublishedCount: 1,
      creatorSortBy: 'weightedEngagementRateByReach',
      setPreset: (preset) => set({ preset }),
      setCustomRange: (customStart, customEnd) =>
        set({ preset: 'custom', customStart, customEnd }),
      setPlatform: (platform) => set({ platform }),
      setContentType: (contentType) => set({ contentType }),
      setCreatorId: (creatorId) => set({ creatorId }),
      setCampaignId: (campaignId) => set({ campaignId }),
      setMetricKey: (metricKey) => set({ metricKey }),
      setGranularity: (granularity) => set({ granularity }),
      setMinPublishedCount: (minPublishedCount) => set({ minPublishedCount }),
      setCreatorSortBy: (creatorSortBy) => set({ creatorSortBy }),
      toFilters: () => {
        const state = get()
        return {
          platform: state.platform,
          contentType: state.contentType,
          creatorId: state.creatorId,
          campaignId: state.campaignId,
        }
      },
    }),
    {
      name: 'pedrocchi.analytics-filters',
      partialize: (state) => ({
        preset: state.preset,
        customStart: state.customStart,
        customEnd: state.customEnd,
        metricKey: state.metricKey,
        granularity: state.granularity,
        minPublishedCount: state.minPublishedCount,
        creatorSortBy: state.creatorSortBy,
      }),
    },
  ),
)
