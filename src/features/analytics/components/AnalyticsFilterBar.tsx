import type { Campaign, Creator } from '@/domain/entities'
import {
  CONTENT_TYPES,
  METRIC_KEYS,
  PLATFORMS,
  type ContentType,
  type MetricKey,
  type Platform,
} from '@/domain/enums'
import { labelContentType, labelMetric, labelPlatform } from '@/i18n/enumLabels'
import { useLocale } from '@/i18n/useLocale'
import { useAnalyticsFilterStore, type CreatorSortKey } from '@/stores/analyticsFilterStore'

interface AnalyticsFilterBarProps {
  creators: Creator[]
  campaigns: Campaign[]
  showMetric?: boolean
  showGranularity?: boolean
  showCreatorRankingControls?: boolean
}

export function AnalyticsFilterBar({
  creators,
  campaigns,
  showMetric = false,
  showGranularity = false,
  showCreatorRankingControls = false,
}: AnalyticsFilterBarProps) {
  const { t } = useLocale()
  const store = useAnalyticsFilterStore()

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-[var(--radius)] border border-border bg-surface p-3 text-xs">
      <label className="flex items-center gap-1 text-muted-foreground">
        <span>{t.analytics.filters.period}</span>
        <select
          className="rounded border border-border bg-background px-2 py-1 text-foreground"
          value={store.preset}
          onChange={(event) =>
            store.setPreset(event.target.value as typeof store.preset)
          }
        >
          <option value="last7">{t.analytics.presets.last7}</option>
          <option value="last30">{t.analytics.presets.last30}</option>
          <option value="thisWeek">{t.analytics.presets.thisWeek}</option>
          <option value="thisMonth">{t.analytics.presets.thisMonth}</option>
          <option value="custom">{t.analytics.presets.custom}</option>
        </select>
      </label>

      {store.preset === 'custom' && (
        <>
          <input
            type="date"
            className="rounded border border-border bg-background px-2 py-1 text-foreground"
            value={store.customStart.slice(0, 10)}
            onChange={(event) =>
              store.setCustomRange(event.target.value, store.customEnd || event.target.value)
            }
          />
          <input
            type="date"
            className="rounded border border-border bg-background px-2 py-1 text-foreground"
            value={store.customEnd.slice(0, 10)}
            onChange={(event) =>
              store.setCustomRange(store.customStart || event.target.value, event.target.value)
            }
          />
        </>
      )}

      <label className="flex items-center gap-1 text-muted-foreground">
        <span>{t.analytics.filters.platform}</span>
        <select
          className="rounded border border-border bg-background px-2 py-1 text-foreground"
          value={store.platform}
          onChange={(event) => store.setPlatform(event.target.value as Platform | 'all')}
        >
          <option value="all">{t.analytics.filters.all}</option>
          {PLATFORMS.map((platform) => (
            <option key={platform} value={platform}>
              {labelPlatform(t, platform)}
            </option>
          ))}
        </select>
      </label>

      <label className="flex items-center gap-1 text-muted-foreground">
        <span>{t.analytics.filters.contentType}</span>
        <select
          className="rounded border border-border bg-background px-2 py-1 text-foreground"
          value={store.contentType}
          onChange={(event) => store.setContentType(event.target.value as ContentType | 'all')}
        >
          <option value="all">{t.analytics.filters.all}</option>
          {CONTENT_TYPES.map((type) => (
            <option key={type} value={type}>
              {labelContentType(t, type)}
            </option>
          ))}
        </select>
      </label>

      <label className="flex items-center gap-1 text-muted-foreground">
        <span>{t.analytics.filters.creator}</span>
        <select
          className="rounded border border-border bg-background px-2 py-1 text-foreground"
          value={store.creatorId}
          onChange={(event) =>
            store.setCreatorId(event.target.value as typeof store.creatorId)
          }
        >
          <option value="all">{t.analytics.filters.all}</option>
          <option value="unassigned">{t.planner.unassigned}</option>
          {creators.map((creator) => (
            <option key={creator.id} value={creator.id}>
              {creator.name}
            </option>
          ))}
        </select>
      </label>

      <label className="flex items-center gap-1 text-muted-foreground">
        <span>{t.analytics.filters.campaign}</span>
        <select
          className="rounded border border-border bg-background px-2 py-1 text-foreground"
          value={store.campaignId}
          onChange={(event) =>
            store.setCampaignId(event.target.value as typeof store.campaignId)
          }
        >
          <option value="all">{t.analytics.filters.all}</option>
          <option value="unassigned">{t.planner.unassigned}</option>
          {campaigns.map((campaign) => (
            <option key={campaign.id} value={campaign.id}>
              {campaign.name}
            </option>
          ))}
        </select>
      </label>

      {showMetric && (
        <label className="flex items-center gap-1 text-muted-foreground">
          <span>{t.analytics.filters.metric}</span>
          <select
            className="rounded border border-border bg-background px-2 py-1 text-foreground"
            value={store.metricKey}
            onChange={(event) => store.setMetricKey(event.target.value as MetricKey)}
          >
            {METRIC_KEYS.map((metric) => (
              <option key={metric} value={metric}>
                {labelMetric(t, metric)}
              </option>
            ))}
          </select>
        </label>
      )}

      {showGranularity && (
        <label className="flex items-center gap-1 text-muted-foreground">
          <span>{t.analytics.filters.granularity}</span>
          <select
            className="rounded border border-border bg-background px-2 py-1 text-foreground"
            value={store.granularity}
            onChange={(event) =>
              store.setGranularity(event.target.value as typeof store.granularity)
            }
          >
            <option value="day">{t.analytics.granularity.day}</option>
            <option value="week">{t.analytics.granularity.week}</option>
            <option value="month">{t.analytics.granularity.month}</option>
          </select>
        </label>
      )}

      {showCreatorRankingControls && (
        <>
          <label className="flex items-center gap-1 text-muted-foreground">
            <span>{t.analytics.filters.minPosts}</span>
            <input
              type="number"
              min={1}
              className="w-16 rounded border border-border bg-background px-2 py-1 text-foreground"
              value={store.minPublishedCount}
              onChange={(event) =>
                store.setMinPublishedCount(Math.max(1, Number(event.target.value) || 1))
              }
            />
          </label>
          <label className="flex items-center gap-1 text-muted-foreground">
            <span>{t.analytics.filters.sortBy}</span>
            <select
              className="rounded border border-border bg-background px-2 py-1 text-foreground"
              value={store.creatorSortBy}
              onChange={(event) =>
                store.setCreatorSortBy(event.target.value as CreatorSortKey)
              }
            >
              <option value="weightedEngagementRateByReach">{t.analytics.rank.rate}</option>
              <option value="views">{t.analytics.rank.views}</option>
              <option value="reach">{t.analytics.rank.reach}</option>
              <option value="engagements">{t.analytics.rank.engagements}</option>
              <option value="averageViewsPerPost">{t.analytics.rank.avgViews}</option>
              <option value="publishedCount">{t.analytics.rank.posts}</option>
              <option value="targetAchievement">{t.analytics.rank.target}</option>
            </select>
          </label>
        </>
      )}
    </div>
  )
}
