import { useEffect, useMemo, useState } from 'react'

import { getLocalRepositories } from '@/app/services'
import { deleteCreator } from '@/application/creators/deleteCreator'
import { Button } from '@/components/ui/button'
import type { Creator } from '@/domain/entities'
import { createId, nowIso } from '@/domain/ids'
import { AnalyticsFilterBar } from '@/features/analytics/components/AnalyticsFilterBar'
import { formatMetric, formatPercent } from '@/features/analytics/components/format'
import { CreatorIntelPanel } from '@/features/creators/components/CreatorIntelPanel'
import { useAnalyticsWorkspaceData } from '@/hooks/useAnalyticsWorkspaceData'
import { useLocale } from '@/i18n/useLocale'

export function CreatorsPage() {
  const { t, locale } = useLocale()
  const data = useAnalyticsWorkspaceData()
  const [name, setName] = useState('')
  const [roleLabel, setRoleLabel] = useState('')
  const [editing, setEditing] = useState<Creator | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [selectedCreatorId, setSelectedCreatorId] = useState<string | null>(null)
  const [accountsFocusTick, setAccountsFocusTick] = useState(0)
  const [intelCounts, setIntelCounts] = useState<{
    candidateCount: number
    accountsByCreator: Record<string, number>
  }>({ candidateCount: 0, accountsByCreator: {} })

  const selectedCreator = useMemo(
    () => data.creators.find((creator) => creator.id === selectedCreatorId) ?? null,
    [data.creators, selectedCreatorId],
  )

  useEffect(() => {
    if (!selectedCreatorId || accountsFocusTick === 0) return
    document.getElementById('creator-platform-accounts')?.scrollIntoView?.({
      behavior: 'smooth',
      block: 'start',
    })
  }, [accountsFocusTick, selectedCreatorId])

  function handleViewAccounts(creator: Creator) {
    setSelectedCreatorId(creator.id)
    setAccountsFocusTick((value) => value + 1)
    setError(null)
  }

  function resetForm() {
    setName('')
    setRoleLabel('')
    setEditing(null)
  }

  function startEdit(creator: Creator) {
    setEditing(creator)
    setName(creator.name)
    setRoleLabel(creator.roleLabel ?? '')
    setMessage(null)
    setError(null)
  }

  async function handleSubmit() {
    if (!data.workspaceId || !data.brandId || !name.trim()) return
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      const now = nowIso()
      if (editing) {
        await getLocalRepositories().creators.upsert({
          ...editing,
          name: name.trim(),
          roleLabel: roleLabel.trim() || undefined,
          updatedAt: now,
          deletedAt: undefined,
        })
        setMessage(t.creators.updated)
      } else {
        const creatorId = createId()
        await getLocalRepositories().creators.upsert({
          id: creatorId,
          workspaceId: data.workspaceId,
          brandId: data.brandId,
          name: name.trim(),
          roleLabel: roleLabel.trim() || undefined,
          createdAt: now,
          updatedAt: now,
        })
        setSelectedCreatorId(creatorId)
        setAccountsFocusTick((value) => value + 1)
        setMessage(t.creators.created)
      }
      resetForm()
      await data.refresh()
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : editing
            ? t.creators.updateFailed
            : t.creators.createFailed,
      )
    } finally {
      setBusy(false)
    }
  }

  async function handleDelete(creator: Creator) {
    if (!window.confirm(t.creators.confirmDelete)) return
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      await deleteCreator(getLocalRepositories(), creator.id)
      if (editing?.id === creator.id) resetForm()
      setMessage(t.creators.deleted)
      await data.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : t.creators.deleteFailed)
    } finally {
      setBusy(false)
    }
  }

  if (data.status === 'loading') {
    return <p className="text-sm text-muted-foreground">{t.loadingWorkspace}</p>
  }
  if (data.status === 'error') {
    return <p className="text-sm text-danger">{data.error}</p>
  }

  return (
    <section className="space-y-5">
      <header>
        <h2 className="text-2xl font-semibold tracking-tight text-foreground">
          {t.pages.creators.title}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {t.pages.creators.description}
        </p>
      </header>

      <AnalyticsFilterBar
        creators={data.creators}
        campaigns={data.campaigns}
        showCreatorRankingControls
      />

      <section className="rounded-[var(--radius)] border border-border bg-surface p-4">
        <h3 className="text-sm font-semibold text-foreground">
          {editing ? t.creators.editTitle : t.creators.addTitle}
        </h3>
        <div className="mt-3 flex flex-wrap gap-2">
          <input
            className="min-w-[180px] flex-1 rounded border border-border bg-background px-3 py-1.5 text-sm"
            placeholder={t.creators.namePlaceholder}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <input
            className="min-w-[160px] rounded border border-border bg-background px-3 py-1.5 text-sm"
            placeholder={t.creators.rolePlaceholder}
            value={roleLabel}
            onChange={(event) => setRoleLabel(event.target.value)}
          />
          <Button disabled={busy || !name.trim()} onClick={() => void handleSubmit()}>
            {editing ? t.creators.save : t.creators.add}
          </Button>
          {editing ? (
            <Button variant="secondary" disabled={busy} onClick={resetForm}>
              {t.creators.cancel}
            </Button>
          ) : null}
        </div>
        {message && <p className="mt-2 text-sm text-success">{message}</p>}
        {error && <p className="mt-2 text-sm text-danger">{error}</p>}
      </section>

      <section className="rounded-[var(--radius)] border border-border bg-surface p-4">
        <h3 className="text-sm font-semibold text-foreground">{t.creators.directory}</h3>
        <p className="mt-1 text-xs text-muted-foreground">
          {t.creators.columns.candidates}: {intelCounts.candidateCount}
        </p>
        {selectedCreator ? (
          <p className="mt-2 text-sm text-success" role="status">
            {t.creators.viewingAccounts.replace('{name}', selectedCreator.name)}
          </p>
        ) : (
          <p className="mt-2 text-xs text-muted-foreground">
            {t.creators.viewAccountsHint}
          </p>
        )}
        <div className="mt-3 overflow-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-surface-muted/70 text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-2 py-2">{t.creators.columns.name}</th>
                <th className="px-2 py-2">{t.creators.columns.role}</th>
                <th className="px-2 py-2">{t.creators.columns.accounts}</th>
                <th className="px-2 py-2">{t.creators.columns.updated}</th>
                <th className="px-2 py-2">{t.creators.columns.actions}</th>
              </tr>
            </thead>
            <tbody>
              {data.creators.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-2 py-4 text-muted-foreground">
                    {t.creators.emptyDirectory}
                  </td>
                </tr>
              ) : (
                data.creators.map((creator) => {
                  const viewing = creator.id === selectedCreatorId
                  return (
                    <tr
                      key={creator.id}
                      className={
                        viewing
                          ? 'border-t border-brand/40 bg-brand/10'
                          : 'border-t border-border/70'
                      }
                    >
                      <td className="px-2 py-2 font-medium">{creator.name}</td>
                      <td className="px-2 py-2 text-muted-foreground">
                        {creator.roleLabel ?? '—'}
                      </td>
                      <td className="px-2 py-2 tabular-nums">
                        {intelCounts.accountsByCreator[creator.id] ?? 0}
                      </td>
                      <td className="px-2 py-2 tabular-nums text-muted-foreground">
                        {new Date(creator.updatedAt).toLocaleString(
                          locale === 'zh' ? 'zh-CN' : 'en',
                        )}
                      </td>
                      <td className="px-2 py-2">
                        <div className="flex flex-wrap gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() => startEdit(creator)}
                          >
                            {t.creators.edit}
                          </Button>
                          <Button
                            size="sm"
                            variant={viewing ? 'outline' : 'ghost'}
                            aria-pressed={viewing}
                            disabled={busy}
                            onClick={() => handleViewAccounts(creator)}
                          >
                            {viewing
                              ? t.creators.viewingAccountsAction
                              : t.creators.viewAccounts}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-danger hover:bg-danger/10"
                            disabled={busy}
                            onClick={() => void handleDelete(creator)}
                          >
                            {t.creators.delete}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {data.brandId ? (
        <CreatorIntelPanel
          brandId={data.brandId}
          creators={data.creators}
          selectedCreatorId={selectedCreatorId}
          onSelectCreator={setSelectedCreatorId}
          onCountsChange={setIntelCounts}
        />
      ) : null}

      <section className="rounded-[var(--radius)] border border-border bg-surface p-4">
        <h3 className="text-sm font-semibold text-foreground">{t.creators.ranking}</h3>
        <p className="mt-1 text-xs text-muted-foreground">
          {t.analytics.rank.sampleNote}
        </p>
        <div className="mt-3 overflow-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-surface-muted/70 text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-2 py-2">{t.analytics.rank.creator}</th>
                <th className="px-2 py-2">{t.analytics.rank.contents}</th>
                <th className="px-2 py-2">{t.analytics.rank.views}</th>
                <th className="px-2 py-2">{t.analytics.rank.reach}</th>
                <th className="px-2 py-2">{t.analytics.rank.engagements}</th>
                <th className="px-2 py-2">{t.analytics.rank.rate}</th>
                <th className="px-2 py-2">{t.analytics.rank.avgViews}</th>
                <th className="px-2 py-2">{t.analytics.rank.target}</th>
                <th className="px-2 py-2">{t.analytics.rank.lastPublished}</th>
              </tr>
            </thead>
            <tbody>
              {data.creatorRanks.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-2 py-4 text-muted-foreground">
                    {t.analytics.empty}
                  </td>
                </tr>
              ) : (
                data.creatorRanks.map((row) => (
                  <tr
                    key={row.creatorId ?? 'unassigned'}
                    className="border-t border-border/70"
                  >
                    <td className="px-2 py-2 font-medium">{row.creatorName}</td>
                    <td className="px-2 py-2 tabular-nums">{row.contentCount}</td>
                    <td className="px-2 py-2 tabular-nums">{formatMetric(row.views)}</td>
                    <td className="px-2 py-2 tabular-nums">{formatMetric(row.reach)}</td>
                    <td className="px-2 py-2 tabular-nums">
                      {formatMetric(row.engagements)}
                    </td>
                    <td className="px-2 py-2 tabular-nums">
                      {formatPercent(row.weightedEngagementRateByReach)}
                    </td>
                    <td className="px-2 py-2 tabular-nums">
                      {formatMetric(row.averageViewsPerPost, 1)}
                    </td>
                    <td className="px-2 py-2 tabular-nums">
                      {formatPercent(row.targetAchievement)}
                    </td>
                    <td className="px-2 py-2 tabular-nums text-muted-foreground">
                      {row.lastPublishedAt
                        ? new Date(row.lastPublishedAt).toLocaleDateString(
                            locale === 'zh' ? 'zh-CN' : 'en',
                          )
                        : '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </section>
  )
}
