import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'

import { getLocalRepositories, isCreatorIntelAvailable } from '@/app/services'
import { Button } from '@/components/ui/button'
import type { Creator } from '@/domain/entities'
import { PLATFORMS, type Platform } from '@/domain/enums'
import { useWorkspaceBootstrap } from '@/hooks/useWorkspaceBootstrap'
import { labelPlatform } from '@/i18n/enumLabels'
import { useLocale } from '@/i18n/useLocale'
import {
  fetchCreatorIntelAnalytics,
  rebindCreatorPlatformAccount,
  type CreatorIntelAnalyticsResponse,
} from '@/infrastructure/repositories/createHttpRepositories'

function formatIntelCount(value: string | null | undefined): string {
  if (value === null || value === undefined) return '—'
  const asNumber = Number(value)
  if (Number.isSafeInteger(asNumber)) return asNumber.toLocaleString()
  return value
}

function platformLabel(t: ReturnType<typeof useLocale>['t'], platform: string): string {
  return PLATFORMS.includes(platform as Platform)
    ? labelPlatform(t, platform as Platform)
    : platform
}

function creatorLabel(name: string, deleted: boolean | undefined, deletedLabel: string): string {
  return deleted ? `${name}（${deletedLabel}）` : name
}

function accountLabel(account: {
  displayName: string | null
  handle: string | null
  id: string
}): string {
  return account.displayName || account.handle || account.id
}

export function CreatorAnalyticsPage() {
  const { t } = useLocale()
  const bootstrap = useWorkspaceBootstrap()
  const intelAvailable = isCreatorIntelAvailable()
  const [creators, setCreators] = useState<Creator[]>([])
  const [platform, setPlatform] = useState('')
  const [creatorId, setCreatorId] = useState('')
  const [data, setData] = useState<CreatorIntelAnalyticsResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshTick, setRefreshTick] = useState(0)
  const [rebindTargets, setRebindTargets] = useState<Record<string, string>>({})
  const [rebindBusyId, setRebindBusyId] = useState<string | null>(null)
  const [rebindMessage, setRebindMessage] = useState<string | null>(null)
  const [rebindError, setRebindError] = useState<string | null>(null)

  const brandId = bootstrap.data?.brand.id ?? null

  useEffect(() => {
    if (!brandId) return
    let cancelled = false
    void getLocalRepositories()
      .creators.listByBrand(brandId)
      .then((rows) => {
        if (!cancelled) setCreators(rows)
      })
      .catch(() => {
        if (!cancelled) setCreators([])
      })
    return () => {
      cancelled = true
    }
  }, [brandId])

  useEffect(() => {
    if (!brandId || !intelAvailable) return
    let cancelled = false
    void fetchCreatorIntelAnalytics({
      brandId,
      platform: platform || undefined,
      creatorId: creatorId || undefined,
    })
      .then((payload) => {
        if (!cancelled) {
          setData(payload)
          setError(null)
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : t.creatorAnalytics.loadFailed)
      })
    return () => {
      cancelled = true
    }
  }, [brandId, creatorId, intelAvailable, platform, refreshTick, t.creatorAnalytics.loadFailed])

  const kpis = useMemo(() => {
    if (!data) return []
    return [
      { key: 'content', label: t.creatorAnalytics.kpi.content, value: String(data.contentCount) },
      { key: 'followers', label: t.creatorAnalytics.kpi.followers, value: data.followerCount },
      { key: 'views', label: t.creatorAnalytics.kpi.views, value: data.totals.views },
      { key: 'likes', label: t.creatorAnalytics.kpi.likes, value: data.totals.likes },
      { key: 'comments', label: t.creatorAnalytics.kpi.comments, value: data.totals.comments },
      { key: 'reach', label: t.creatorAnalytics.kpi.reach, value: data.totals.reach },
      { key: 'impressions', label: t.creatorAnalytics.kpi.impressions, value: data.totals.impressions },
    ]
  }, [data, t.creatorAnalytics.kpi])

  if (bootstrap.status === 'loading') {
    return <p className="text-sm text-muted-foreground">{t.loadingWorkspace}</p>
  }
  if (bootstrap.status === 'error') {
    return <p className="text-sm text-danger">{bootstrap.error}</p>
  }

  return (
    <section className="space-y-5">
      <header>
        <h2 className="text-2xl font-semibold tracking-tight text-foreground">
          {t.pages.creatorAnalytics.title}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">{t.pages.creatorAnalytics.description}</p>
        <p className="mt-2 text-sm">
          <Link className="text-brand underline-offset-2 hover:underline" to="/creator-insights">
            {t.creatorAnalytics.openInsights}
          </Link>
        </p>
      </header>

      {!intelAvailable ? (
        <p className="rounded-[var(--radius)] border border-border bg-surface px-3 py-2 text-sm text-muted-foreground">
          {t.creatorAnalytics.dexieNotice}
        </p>
      ) : null}

      {intelAvailable ? (
        <div className="flex flex-wrap gap-3">
          <label className="text-sm text-muted-foreground">
            {t.creatorAnalytics.platform}
            <select
              className="ml-2 rounded-[var(--radius)] border border-border bg-surface px-2 py-1 text-foreground"
              value={platform}
              onChange={(event) => {
                setPlatform(event.target.value)
                setData(null)
                setError(null)
              }}
            >
              <option value="">{t.creatorAnalytics.all}</option>
              {PLATFORMS.map((item) => (
                <option key={item} value={item}>
                  {labelPlatform(t, item)}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm text-muted-foreground">
            {t.creatorAnalytics.creator}
            <select
              className="ml-2 rounded-[var(--radius)] border border-border bg-surface px-2 py-1 text-foreground"
              value={creatorId}
              onChange={(event) => {
                setCreatorId(event.target.value)
                setData(null)
                setError(null)
              }}
            >
              <option value="">{t.creatorAnalytics.all}</option>
              {creators.map((creator) => (
                <option key={creator.id} value={creator.id}>
                  {creator.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      ) : null}

      {error ? <p className="text-sm text-danger">{error}</p> : null}
      {rebindMessage ? <p className="text-sm text-success">{rebindMessage}</p> : null}
      {rebindError ? <p className="text-sm text-danger">{rebindError}</p> : null}
      {intelAvailable && !data && !error ? (
        <p className="text-sm text-muted-foreground">{t.creatorAnalytics.loading}</p>
      ) : null}

      {intelAvailable && data && data.contentCount === 0 ? (
        <p className="text-sm text-muted-foreground">{t.creatorAnalytics.empty}</p>
      ) : null}

      {intelAvailable && data ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {kpis.map((item) => (
              <article
                key={item.key}
                className="rounded-[var(--radius)] border border-border bg-surface p-3"
              >
                <p className="text-xs text-muted-foreground">{item.label}</p>
                <p className="mt-2 text-xl font-semibold tabular-nums tracking-tight text-foreground">
                  {item.key === 'content' ? item.value : formatIntelCount(item.value)}
                </p>
              </article>
            ))}
          </div>

          <section className="rounded-[var(--radius)] border border-border bg-surface p-4">
            <h3 className="text-base font-semibold">{t.creatorAnalytics.byPlatform}</h3>
            {data.byPlatform.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">{t.creatorAnalytics.noRows}</p>
            ) : (
              <table className="mt-3 w-full text-left text-sm">
                <thead>
                  <tr className="text-muted-foreground">
                    <th className="py-1 font-medium">{t.creatorAnalytics.platform}</th>
                    <th className="py-1 font-medium">{t.creatorAnalytics.kpi.content}</th>
                    <th className="py-1 font-medium">{t.creatorAnalytics.kpi.views}</th>
                    <th className="py-1 font-medium">{t.creatorAnalytics.kpi.likes}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.byPlatform.map((row) => (
                    <tr key={row.platform} className="border-t border-border">
                      <td className="py-2">{platformLabel(t, row.platform)}</td>
                      <td className="py-2 tabular-nums">{row.contentCount}</td>
                      <td className="py-2 tabular-nums">{formatIntelCount(row.views)}</td>
                      <td className="py-2 tabular-nums">{formatIntelCount(row.likes)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          <section className="rounded-[var(--radius)] border border-border bg-surface p-4">
            <h3 className="text-base font-semibold">{t.creatorAnalytics.byCreator}</h3>
            {data.byCreator.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">{t.creatorAnalytics.noRows}</p>
            ) : (
              <table className="mt-3 w-full text-left text-sm">
                <thead>
                  <tr className="text-muted-foreground">
                    <th className="py-1 font-medium">{t.creatorAnalytics.creator}</th>
                    <th className="py-1 font-medium">{t.creatorAnalytics.kpi.content}</th>
                    <th className="py-1 font-medium">{t.creatorAnalytics.kpi.views}</th>
                    <th className="py-1 font-medium">{t.creatorAnalytics.kpi.likes}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.byCreator.map((row) => (
                    <tr key={row.creatorId} className="border-t border-border">
                      <td className="py-2">
                        {creatorLabel(
                          row.creatorName,
                          row.creatorDeleted,
                          t.creatorAnalytics.deletedCreator,
                        )}
                      </td>
                      <td className="py-2 tabular-nums">{row.contentCount}</td>
                      <td className="py-2 tabular-nums">{formatIntelCount(row.views)}</td>
                      <td className="py-2 tabular-nums">{formatIntelCount(row.likes)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          {(data.orphanedAccounts?.length ?? 0) > 0 ? (
            <section className="rounded-[var(--radius)] border border-border bg-surface p-4">
              <h3 className="text-base font-semibold">{t.creatorAnalytics.orphanedTitle}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{t.creatorAnalytics.orphanedHint}</p>
              <table className="mt-3 w-full text-left text-sm">
                <thead>
                  <tr className="text-muted-foreground">
                    <th className="py-1 font-medium">{t.creatorAnalytics.creator}</th>
                    <th className="py-1 font-medium">{t.creatorAnalytics.platform}</th>
                    <th className="py-1 font-medium">{t.creatorAnalytics.orphanedAccount}</th>
                    <th className="py-1 font-medium">{t.creatorAnalytics.orphanedWorks}</th>
                    <th className="py-1 font-medium">{t.creatorAnalytics.rebindCreator}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.orphanedAccounts?.map((account) => (
                    <tr key={account.id} className="border-t border-border">
                      <td className="py-2">
                        {creatorLabel(
                          account.creatorName,
                          true,
                          t.creatorAnalytics.deletedCreator,
                        )}
                      </td>
                      <td className="py-2">{platformLabel(t, account.platform)}</td>
                      <td className="py-2">{accountLabel(account)}</td>
                      <td className="py-2 tabular-nums">{account.contentCount}</td>
                      <td className="py-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            className="rounded-[var(--radius)] border border-border bg-surface px-2 py-1 text-foreground"
                            aria-label={t.creatorAnalytics.rebindSelect}
                            value={rebindTargets[account.id] ?? ''}
                            onChange={(event) => {
                              const value = event.target.value
                              setRebindTargets((current) => ({ ...current, [account.id]: value }))
                              setRebindError(null)
                              setRebindMessage(null)
                            }}
                          >
                            <option value="">{t.creatorAnalytics.rebindSelect}</option>
                            {creators.map((creator) => (
                              <option key={creator.id} value={creator.id}>
                                {creator.name}
                              </option>
                            ))}
                          </select>
                          <Button
                            size="sm"
                            disabled={rebindBusyId === account.id}
                            onClick={() => {
                              const targetId = rebindTargets[account.id]
                              if (!brandId || !targetId) {
                                setRebindError(t.creatorAnalytics.rebindNeedCreator)
                                return
                              }
                              setRebindBusyId(account.id)
                              setRebindError(null)
                              setRebindMessage(null)
                              void rebindCreatorPlatformAccount({
                                accountId: account.id,
                                brandId,
                                creatorId: targetId,
                              })
                                .then(() => {
                                  setRebindMessage(t.creatorAnalytics.rebindSuccess)
                                  setRefreshTick((value) => value + 1)
                                })
                                .catch((err: unknown) => {
                                  setRebindError(
                                    err instanceof Error
                                      ? err.message
                                      : t.creatorAnalytics.rebindFailed,
                                  )
                                })
                                .finally(() => {
                                  setRebindBusyId(null)
                                })
                            }}
                          >
                            {rebindBusyId === account.id
                              ? t.creatorAnalytics.rebinding
                              : t.creatorAnalytics.rebindCreator}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ) : null}

          <section className="rounded-[var(--radius)] border border-border bg-surface p-4">
            <h3 className="text-base font-semibold">{t.creatorAnalytics.topContents}</h3>
            {data.topContents.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">{t.creatorAnalytics.noRows}</p>
            ) : (
              <table className="mt-3 w-full text-left text-sm">
                <thead>
                  <tr className="text-muted-foreground">
                    <th className="py-1 font-medium">{t.creatorAnalytics.content}</th>
                    <th className="py-1 font-medium">{t.creatorAnalytics.creator}</th>
                    <th className="py-1 font-medium">{t.creatorAnalytics.platform}</th>
                    <th className="py-1 font-medium">{t.creatorAnalytics.kpi.views}</th>
                    <th className="py-1 font-medium">{t.creatorAnalytics.kpi.likes}</th>
                    <th className="py-1 font-medium">{t.creatorAnalytics.kpi.reach}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.topContents.map((row) => (
                    <tr key={row.id} className="border-t border-border">
                      <td className="py-2">{row.title ?? row.id}</td>
                      <td className="py-2">
                        {creatorLabel(
                          row.creatorName,
                          row.creatorDeleted,
                          t.creatorAnalytics.deletedCreator,
                        )}
                      </td>
                      <td className="py-2">{platformLabel(t, row.platform)}</td>
                      <td className="py-2 tabular-nums">{formatIntelCount(row.views)}</td>
                      <td className="py-2 tabular-nums">{formatIntelCount(row.likes)}</td>
                      <td className="py-2 tabular-nums">{formatIntelCount(row.reach)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          <section className="rounded-[var(--radius)] border border-border bg-surface p-4">
            <h3 className="text-base font-semibold">{t.creatorAnalytics.trend}</h3>
            {data.trend.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">{t.creatorAnalytics.emptyTrend}</p>
            ) : (
              <table className="mt-3 w-full text-left text-sm">
                <thead>
                  <tr className="text-muted-foreground">
                    <th className="py-1 font-medium">{t.creatorAnalytics.bucket}</th>
                    <th className="py-1 font-medium">{t.creatorAnalytics.kpi.views}</th>
                    <th className="py-1 font-medium">{t.creatorAnalytics.kpi.likes}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.trend.map((row) => (
                    <tr key={row.captureBucket} className="border-t border-border">
                      <td className="py-2">{row.captureBucket}</td>
                      <td className="py-2 tabular-nums">{formatIntelCount(row.views)}</td>
                      <td className="py-2 tabular-nums">{formatIntelCount(row.likes)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </>
      ) : null}
    </section>
  )
}
