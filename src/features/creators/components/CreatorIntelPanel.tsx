import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'

import { isCreatorIntelAvailable } from '@/app/services'
import { Button } from '@/components/ui/button'
import {
  resolveConnectionAuthStatus,
  resolveCreatorAccountAuthStatus,
  type CreatorAccountAuthStatus,
} from '@/domain/creatorIntel/accountAuthStatus'
import type { CreatorIntelCapabilitiesResponse } from '@/domain/creatorIntel/types'
import {
  CreatorIntelUrlError,
  parseCreatorIntelUrl,
  type ParsedCreatorUrl,
} from '@/domain/creatorIntel/urlSafety'
import type { Creator } from '@/domain/entities'
import { PLATFORMS, type Platform } from '@/domain/enums'
import {
  acceptCreatorDiscoveryCandidate,
  bindAuthorizationResource,
  bindCreatorPlatformAccount,
  previewCreatorPublicProfile,
  refreshCreatorPublicProfile,
  enqueueCreatorSyncJob,
  fetchCreatorIntelCapabilities,
  listCreatorSyncJobLogs,
  listCreatorSyncJobs,
  retryCreatorSyncJob,
  importCreatorDiscoveryUrl,
  listAuthorizationResources,
  listCreatorContents,
  deleteCreatorDiscoveryCandidate,
  listCreatorDiscoveryCandidates,
  listCreatorPlatformAccounts,
  listPlatformAuthorizations,
  rejectCreatorDiscoveryCandidate,
  revokePlatformAuthorization,
  searchCreatorDiscovery,
  startPlatformAuthorization,
  type CreatorIntelAccount,
  type CreatorPublicProfilePreview,
  type CreatorIntelCandidate,
  type CreatorIntelConnection,
  type CreatorIntelContent,
  type CreatorIntelResource,
  type CreatorIntelSyncJob,
  type CreatorIntelSyncLog,
} from '@/infrastructure/repositories/createHttpRepositories'
import { useLocale } from '@/i18n/useLocale'

interface CreatorIntelPanelProps {
  brandId: string
  creators: Creator[]
  selectedCreatorId: string | null
  onSelectCreator: (creatorId: string | null) => void
  onCountsChange?: (counts: {
    candidateCount: number
    accountsByCreator: Record<string, number>
  }) => void
}

const ACTIVE_SYNC_STATUSES = new Set(['queued', 'running', 'retry_wait'])

function wait(ms: number) {
  return new Promise<void>((resolve) => {
    window.setTimeout(resolve, ms)
  })
}

export function CreatorIntelPanel({
  brandId,
  creators,
  selectedCreatorId,
  onSelectCreator,
  onCountsChange,
}: CreatorIntelPanelProps) {
  const { t, locale } = useLocale()
  const intelAvailable = isCreatorIntelAvailable()
  const [capabilities, setCapabilities] =
    useState<CreatorIntelCapabilitiesResponse | null>(null)
  const [candidates, setCandidates] = useState<CreatorIntelCandidate[]>([])
  const [accounts, setAccounts] = useState<CreatorIntelAccount[]>([])
  const [connections, setConnections] = useState<CreatorIntelConnection[]>([])
  const [resources, setResources] = useState<CreatorIntelResource[]>([])
  const [contents, setContents] = useState<CreatorIntelContent[]>([])
  const [jobs, setJobs] = useState<CreatorIntelSyncJob[]>([])
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null)
  const [logs, setLogs] = useState<CreatorIntelSyncLog[]>([])
  const [logsLoading, setLogsLoading] = useState(false)
  const [activeConnectionId, setActiveConnectionId] = useState('')
  const [url, setUrl] = useState('')
  const [query, setQuery] = useState('')
  const [platformUrls, setPlatformUrls] = useState<Record<Platform, string>>({
    youtube: '',
    instagram: '',
    facebook: '',
    tiktok: '',
  })
  const [bindPreview, setBindPreview] = useState<
    Array<{
      platform: Platform
      url: string
      parsed?: ParsedCreatorUrl
      profile?: CreatorPublicProfilePreview['profile']
      error?: string
    }>
  >([])
  const [acceptCreatorId, setAcceptCreatorId] = useState('')
  const [urlDraftCreatorId, setUrlDraftCreatorId] = useState(selectedCreatorId)
  const [busy, setBusy] = useState(false)
  const [pendingKey, setPendingKey] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const youtubeSearchEnabled = Boolean(
    capabilities?.platforms.find((item) => item.platform === 'youtube')
      ?.publicAccountDiscovery,
  )

  const creatorIds = creators.map((item) => item.id).join(',')

  const refreshIntel = useCallback(async () => {
    const [nextCapabilities, listed, nextConnections, nextJobs] = await Promise.all([
      fetchCreatorIntelCapabilities(brandId),
      listCreatorDiscoveryCandidates({ brandId, pageSize: 50 }),
      listPlatformAuthorizations(brandId),
      listCreatorSyncJobs(brandId),
    ])
    setCapabilities(nextCapabilities)
    setCandidates(listed.items)
    setConnections(nextConnections)
    setJobs(nextJobs)

    const accountsByCreator: Record<string, number> = {}
    const ids = creatorIds ? creatorIds.split(',') : []
    await Promise.all(
      ids.map(async (creatorId) => {
        const rows = await listCreatorPlatformAccounts({ creatorId, brandId })
        accountsByCreator[creatorId] = rows.length
        if (creatorId === selectedCreatorId) setAccounts(rows)
      }),
    )
    if (!selectedCreatorId) {
      setAccounts([])
      setContents([])
    } else {
      setContents(await listCreatorContents({ creatorId: selectedCreatorId, brandId }))
    }
    onCountsChange?.({ candidateCount: listed.total, accountsByCreator })
  }, [brandId, creatorIds, onCountsChange, selectedCreatorId])

  useEffect(() => {
    if (!intelAvailable) return
    // Intel lists load from the local API after the directory is ready.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional data bootstrap
    void refreshIntel().catch((err: unknown) => {
      setError(err instanceof Error ? err.message : t.creators.importFailed)
    })
  }, [intelAvailable, refreshIntel, t.creators.importFailed, creatorIds])

  const selectedCreator = useMemo(
    () => creators.find((item) => item.id === selectedCreatorId) ?? null,
    [creators, selectedCreatorId],
  )

  const visibleCandidates = useMemo(
    () =>
      candidates.filter((candidate) => {
        if (candidate.status !== 'accepted') return true
        return (
          Boolean(selectedCreatorId) && candidate.matchedCreatorId === selectedCreatorId
        )
      }),
    [candidates, selectedCreatorId],
  )

  function creatorNameForCandidate(candidate: CreatorIntelCandidate) {
    if (!candidate.matchedCreatorId) return t.creators.unboundCreator
    return (
      creators.find((creator) => creator.id === candidate.matchedCreatorId)?.name ??
      t.creators.unboundCreator
    )
  }

  if (urlDraftCreatorId !== selectedCreatorId) {
    setUrlDraftCreatorId(selectedCreatorId)
    setBindPreview([])
    setPlatformUrls({ youtube: '', instagram: '', facebook: '', tiktok: '' })
    setAcceptCreatorId(selectedCreatorId ?? '')
  }

  async function previewPlatformUrls() {
    const rows: Array<{
      platform: Platform
      url: string
      parsed?: ParsedCreatorUrl
      profile?: CreatorPublicProfilePreview['profile']
      error?: string
    }> = []
    for (const platform of PLATFORMS) {
      const url = platformUrls[platform].trim()
      if (!url) continue
      try {
        const parsed = parseCreatorIntelUrl(url, platform)
        if (parsed.kind !== 'account' || !parsed.platformUserId) {
          rows.push({ platform, url, error: t.creators.previewNeedAccountUrl })
          continue
        }
        rows.push({ platform, url, parsed })
      } catch (err) {
        rows.push({
          platform,
          url,
          error:
            err instanceof CreatorIntelUrlError ? err.message : t.creators.bindFailed,
        })
      }
    }
    if (rows.length === 0) {
      setBindPreview([])
      setError(t.creators.previewNeedUrl)
      setMessage(null)
      return
    }
    setBusy(true)
    setPendingKey('preview')
    setError(null)
    setMessage(t.creators.previewingBind)
    try {
      const previewed = await Promise.all(
        rows.map(async (row) => {
          if (!row.parsed) return row
          const preview = await previewCreatorPublicProfile({ brandId, url: row.url })
          return { ...row, parsed: row.parsed, profile: preview.profile }
        }),
      )
      setBindPreview(previewed)
      setMessage(t.creators.previewReady)
    } catch (err) {
      setBindPreview(rows)
      setMessage(null)
      setError(err instanceof Error ? err.message : t.creators.bindFailed)
    } finally {
      setBusy(false)
      setPendingKey(null)
    }
  }

  const previewReady =
    bindPreview.length > 0 && bindPreview.every((row) => row.parsed && !row.error)

  function jobStatusLabel(status: string) {
    return t.creators.jobStatus[status as keyof typeof t.creators.jobStatus] ?? status
  }

  function authStatusLabel(status: CreatorAccountAuthStatus) {
    return t.creators.authStatus[status]
  }

  function authStatusClass(status: CreatorAccountAuthStatus) {
    if (status === 'authorized') return 'text-success'
    if (status === 'expired' || status === 'revoked') return 'text-danger'
    return 'text-muted-foreground'
  }

  function connectionForAccount(account: CreatorIntelAccount) {
    if (!account.connectionId) return null
    return connections.find((item) => item.id === account.connectionId) ?? null
  }

  function formatAuthExpiry(expiresAt: string | null) {
    if (!expiresAt) return null
    const date = new Date(expiresAt)
    if (Number.isNaN(date.getTime())) return null
    return t.creators.authExpiresAt.replace(
      '{time}',
      date.toLocaleString(locale === 'zh' ? 'zh-CN' : 'en'),
    )
  }

  function providerLabel(provider: string) {
    return (
      t.creators.authProvider[provider as keyof typeof t.creators.authProvider] ??
      provider
    )
  }

  function latestJobForAccount(accountId: string) {
    return jobs.find((job) => job.platformAccountId === accountId) ?? null
  }

  async function settleSyncJob(job: CreatorIntelSyncJob) {
    if (!ACTIVE_SYNC_STATUSES.has(job.status)) return job
    setMessage(t.creators.syncInProgress)
    let latest = job
    for (let attempt = 0; attempt < 40; attempt += 1) {
      await wait(500)
      const listed = await listCreatorSyncJobs(brandId)
      setJobs(listed)
      latest = listed.find((item) => item.id === job.id) ?? latest
      if (!ACTIVE_SYNC_STATUSES.has(latest.status)) return latest
    }
    return latest
  }

  function localizeJobError(message: string | null) {
    if (!message) return null
    if (message === 'Authorized collection requires an active connection') {
      return t.creators.syncErrorUnauthorized
    }
    if (message === 'Authorization expired') return t.creators.syncErrorExpired
    if (message === 'Authorization was revoked') return t.creators.syncErrorRevoked
    if (message === 'Public works require login on this platform page') {
      return t.creators.syncErrorPublicLogin
    }
    if (
      message === 'Public works list was not visible on the page' ||
      message === 'Public works fetch failed'
    ) {
      return t.creators.syncErrorPublicUnavailable
    }
    return message
  }

  function syncResultMessage(job: CreatorIntelSyncJob) {
    if (job.status === 'blocked') return t.creators.syncBlocked
    if (job.status === 'succeeded') return t.creators.syncSucceeded
    if (job.status === 'failed') {
      const detail = localizeJobError(job.errorMessage)
      return detail
        ? `${t.creators.syncFailedStatus} ${detail}`
        : t.creators.syncFailedStatus
    }
    if (ACTIVE_SYNC_STATUSES.has(job.status)) return t.creators.syncStillQueued
    return t.creators.syncQueued
  }

  if (!intelAvailable) {
    return (
      <section
        id="creator-platform-accounts"
        className="scroll-mt-4 rounded-[var(--radius)] border border-border bg-surface p-4"
      >
        <h3 className="text-sm font-semibold text-foreground">{t.creators.intelTitle}</h3>
        {selectedCreator ? (
          <p className="mt-2 text-sm text-success" role="status">
            {t.creators.viewingAccounts.replace('{name}', selectedCreator.name)}
          </p>
        ) : null}
        <p className="mt-2 text-sm text-muted-foreground">
          {t.creators.intelDexieNotice}
        </p>
      </section>
    )
  }

  async function run(
    action: () => Promise<void>,
    fallback: string,
    pending: string = t.creators.actionRunning,
    key?: string,
  ) {
    setBusy(true)
    setPendingKey(key ?? pending)
    setError(null)
    setMessage(pending)
    try {
      await action()
      await refreshIntel()
    } catch (err) {
      setMessage(null)
      setError(err instanceof Error ? err.message : fallback)
    } finally {
      setBusy(false)
      setPendingKey(null)
    }
  }

  return (
    <section className="space-y-4">
      {busy || message || error ? (
        <div
          className="sticky top-2 z-20 rounded-[var(--radius)] border border-border bg-surface p-3 shadow-sm"
          role="status"
          aria-live="polite"
        >
          {message ? <p className="text-sm text-success">{message}</p> : null}
          {error ? <p className="text-sm text-danger">{error}</p> : null}
        </div>
      ) : null}

      <section
        id="creator-platform-accounts"
        className="scroll-mt-4 rounded-[var(--radius)] border border-border bg-surface p-4"
      >
        <h3 className="text-sm font-semibold text-foreground">
          {t.creators.accountsTitle}
        </h3>
        {selectedCreator ? (
          <>
            <p className="mt-1 text-sm text-success" role="status">
              {t.creators.viewingAccounts.replace('{name}', selectedCreator.name)}
            </p>
            <p className="mt-2 text-xs text-muted-foreground">{t.creators.urlBindHint}</p>
            <div className="mt-3 grid gap-2">
              {PLATFORMS.map((platform) => (
                <label key={platform} className="grid gap-1 text-sm">
                  <span className="text-xs text-muted-foreground">
                    {t.enums.platforms[platform]}
                  </span>
                  <input
                    className="rounded border border-border bg-background px-3 py-1.5 text-sm"
                    placeholder={t.creators.platformUrlPlaceholder[platform]}
                    value={platformUrls[platform]}
                    onChange={(event) => {
                      const value = event.target.value
                      setPlatformUrls((current) => ({ ...current, [platform]: value }))
                      setBindPreview([])
                    }}
                  />
                </label>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                variant="outline"
                disabled={
                  busy || PLATFORMS.every((platform) => !platformUrls[platform].trim())
                }
                onClick={() => void previewPlatformUrls()}
              >
                {pendingKey === 'preview' ? t.creators.previewingBind : t.creators.previewBind}
              </Button>
              <Button
                disabled={busy || !previewReady}
                onClick={() =>
                  void run(
                    async () => {
                      for (const row of bindPreview) {
                        if (!row.parsed) continue
                        await bindCreatorPlatformAccount({
                          creatorId: selectedCreator.id,
                          brandId,
                          url: row.url,
                        })
                      }
                      setPlatformUrls({
                        youtube: '',
                        instagram: '',
                        facebook: '',
                        tiktok: '',
                      })
                      setBindPreview([])
                      setMessage(t.creators.bound)
                    },
                    t.creators.bindFailed,
                    t.creators.binding,
                    'bind',
                  )
                }
              >
                {pendingKey === 'bind' ? t.creators.binding : t.creators.confirmBind}
              </Button>
            </div>
            {bindPreview.length > 0 ? (
              <ul className="mt-3 space-y-2">
                <li className="text-xs text-muted-foreground">
                  {t.creators.previewReady}
                </li>
                {bindPreview.map((row) => (
                  <li
                    key={row.platform}
                    className="rounded border border-border/70 px-3 py-2 text-sm"
                  >
                    <div className="font-medium">{t.enums.platforms[row.platform]}</div>
                    {row.parsed ? (
                      <PublicProfileSummary
                        displayName={row.profile?.displayName ?? row.parsed.handle ?? row.parsed.platformUserId}
                        handle={row.profile?.handle ?? row.parsed.handle ?? row.parsed.platformUserId}
                        profileUrl={row.parsed.profileUrl}
                        avatarUrl={row.profile?.avatarUrl ?? null}
                        bio={row.profile?.bio ?? null}
                        followerCount={row.profile?.followerCount ?? null}
                        followingCount={row.profile?.followingCount ?? null}
                        contentCount={row.profile?.contentCount ?? null}
                        verified={row.profile?.verified ?? null}
                        fetchStatus={row.profile?.fetchStatus ?? null}
                        missingFields={row.profile?.missingFields ?? []}
                        failureReason={row.profile?.failureReason ?? null}
                        labels={t.creators}
                      />
                    ) : (
                      <div className="text-xs text-danger">{row.error}</div>
                    )}
                  </li>
                ))}
              </ul>
            ) : null}
            <ul className="mt-3 space-y-2">
              {accounts.length === 0 ? (
                <li className="text-sm text-muted-foreground">
                  {t.creators.emptyAccounts}
                </li>
              ) : (
                accounts.map((account) => {
                  const latestJob = latestJobForAccount(account.id)
                  const syncing = pendingKey === `sync:${account.id}`
                  const authStatus = resolveCreatorAccountAuthStatus(account, connections)
                  return (
                    <li
                      key={account.id}
                      className="rounded border border-border/70 px-3 py-2 text-sm"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">
                          {t.enums.platforms[
                            account.platform as keyof typeof t.enums.platforms
                          ] ?? account.platform}
                        </span>
                        <span className="text-muted-foreground">
                          {account.displayName ??
                            account.handle ??
                            account.platformUserId}
                        </span>
                        <span
                          className={`text-xs font-medium ${authStatusClass(authStatus)}`}
                        >
                          {authStatusLabel(authStatus)}
                        </span>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() =>
                            void run(
                              async () => {
                                await refreshCreatorPublicProfile({
                                  creatorId: selectedCreator.id,
                                  accountId: account.id,
                                  brandId,
                                })
                                setMessage(t.creators.profileSaved)
                              },
                              t.creators.profileFetchFailed,
                              t.creators.refreshingProfile,
                              `profile:${account.id}`,
                            )
                          }
                        >
                          {pendingKey === `profile:${account.id}`
                            ? t.creators.refreshingProfile
                            : t.creators.refreshProfile}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() =>
                            void run(
                              async () => {
                                const job = await enqueueCreatorSyncJob({
                                  brandId,
                                  platformAccountId: account.id,
                                })
                                const settled = await settleSyncJob(job)
                                setSelectedJobId(settled.id)
                                setMessage(syncResultMessage(settled))
                              },
                              t.creators.syncFailed,
                              t.creators.syncInProgress,
                              `sync:${account.id}`,
                            )
                          }
                        >
                          {syncing ? t.creators.syncing : t.creators.syncNow}
                        </Button>
                      </div>
                      <PublicProfileSummary
                        displayName={account.displayName}
                        handle={account.handle ?? account.platformUserId}
                        profileUrl={account.profileUrl}
                        avatarUrl={account.avatarUrl}
                        bio={account.bio}
                        followerCount={account.followerCount}
                        followingCount={account.followingCount}
                        contentCount={account.contentCount}
                        verified={account.verified}
                        fetchStatus={account.profileFetchStatus}
                        missingFields={account.profileMissingFields ?? []}
                        failureReason={account.profileFailureReason}
                        labels={t.creators}
                      />
                      {syncing ? (
                        <p className="mt-1 text-xs text-muted-foreground">
                          {t.creators.syncInProgress}
                        </p>
                      ) : latestJob ? (
                        <p className="mt-1 text-xs text-muted-foreground">
                          {t.creators.syncHistory}: {jobStatusLabel(latestJob.status)}
                          {localizeJobError(latestJob.errorMessage)
                            ? ` · ${localizeJobError(latestJob.errorMessage)}`
                            : ''}
                        </p>
                      ) : null}
                    </li>
                  )
                })
              )}
            </ul>
          </>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">{t.creators.selectCreator}</p>
        )}
      </section>

      <section
        id="creator-platform-auth"
        className="scroll-mt-4 rounded-[var(--radius)] border border-border bg-surface p-4"
      >
        <h3 className="text-sm font-semibold text-foreground">{t.creators.authTitle}</h3>
        <p className="mt-1 text-xs text-muted-foreground">{t.creators.authHint}</p>
        {selectedCreator ? (
          <div className="mt-3">
            <p className="text-sm text-success" role="status">
              {t.creators.viewingAuth.replace('{name}', selectedCreator.name)}
            </p>
            {accounts.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">
                {t.creators.authAccountEmpty}
              </p>
            ) : (
              <ul className="mt-2 space-y-2">
                {accounts.map((account) => {
                  const connection = connectionForAccount(account)
                  const authStatus = resolveCreatorAccountAuthStatus(account, connections)
                  const expiry = formatAuthExpiry(connection?.expiresAt ?? null)
                  return (
                    <li
                      key={`auth-${account.id}`}
                      className="rounded border border-border/70 px-3 py-2 text-sm"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">
                          {t.enums.platforms[
                            account.platform as keyof typeof t.enums.platforms
                          ] ?? account.platform}
                        </span>
                        <span className="text-muted-foreground">
                          {account.displayName ??
                            account.handle ??
                            account.platformUserId}
                        </span>
                        <span
                          className={`text-xs font-medium ${authStatusClass(authStatus)}`}
                        >
                          {authStatusLabel(authStatus)}
                        </span>
                        {connection ? (
                          <span className="text-xs text-muted-foreground">
                            {providerLabel(connection.provider)}
                          </span>
                        ) : null}
                      </div>
                      {expiry &&
                      (authStatus === 'authorized' || authStatus === 'expired') ? (
                        <p className="mt-1 text-xs text-muted-foreground">{expiry}</p>
                      ) : null}
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">
            {t.creators.authNeedCreator}
          </p>
        )}
        <p className="mt-1 text-xs text-muted-foreground">
          <Link className="text-brand underline-offset-2 hover:underline" to="/settings">
            {t.creators.authOpenSettings}
          </Link>
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {(['google', 'meta', 'tiktok'] as const).map((provider) => {
            const configured = Boolean(capabilities?.oauthConfigured[provider])
            return (
              <Button
                key={provider}
                variant="outline"
                disabled={busy || !configured}
                onClick={() =>
                  void run(
                    async () => {
                      const started = await startPlatformAuthorization({
                        provider,
                        brandId,
                      })
                      window.location.assign(started.authorizationUrl)
                    },
                    t.creators.authFailed,
                    t.creators.connecting,
                    `connect:${provider}`,
                  )
                }
              >
                {pendingKey === `connect:${provider}`
                  ? t.creators.connecting
                  : configured
                    ? t.creators.authConnect[provider]
                    : t.creators.authUnavailable[provider]}
              </Button>
            )
          })}
        </div>
        <ul className="mt-3 space-y-2">
          {connections.length === 0 ? (
            <li className="text-sm text-muted-foreground">
              {t.creators.emptyConnections}
            </li>
          ) : (
            connections.map((connection) => {
              const authStatus = resolveConnectionAuthStatus(connection)
              const expiry = formatAuthExpiry(connection.expiresAt)
              return (
                <li
                  key={connection.id}
                  className="flex flex-wrap items-center gap-2 text-sm"
                >
                  <span className="font-medium">
                    {providerLabel(connection.provider)}
                  </span>
                  <span className={`text-xs font-medium ${authStatusClass(authStatus)}`}>
                    {authStatusLabel(authStatus)}
                  </span>
                  {expiry && (authStatus === 'authorized' || authStatus === 'expired') ? (
                    <span className="text-xs text-muted-foreground">{expiry}</span>
                  ) : null}
                  {connection.status === 'active' ? (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() =>
                          void run(
                            async () => {
                              setActiveConnectionId(connection.id)
                              setResources(
                                await listAuthorizationResources({
                                  connectionId: connection.id,
                                  brandId,
                                }),
                              )
                              setMessage(t.creators.resourcesListed)
                            },
                            t.creators.authFailed,
                            t.creators.listingResources,
                            `resources:${connection.id}`,
                          )
                        }
                      >
                        {pendingKey === `resources:${connection.id}`
                          ? t.creators.listingResources
                          : t.creators.listResources}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        onClick={() =>
                          void run(
                            async () => {
                              await revokePlatformAuthorization({
                                connectionId: connection.id,
                                brandId,
                              })
                              setResources([])
                              setMessage(t.creators.authRevoked)
                            },
                            t.creators.revokeFailed,
                            t.creators.revoking,
                            `revoke:${connection.id}`,
                          )
                        }
                      >
                        {pendingKey === `revoke:${connection.id}`
                          ? t.creators.revoking
                          : t.creators.revoke}
                      </Button>
                    </>
                  ) : null}
                </li>
              )
            })
          )}
        </ul>
        {resources.length > 0 && selectedCreator ? (
          <ul className="mt-3 space-y-2">
            {resources.map((resource) => (
              <li
                key={`${resource.platform}:${resource.platformUserId}`}
                className="flex flex-wrap items-center gap-2 text-sm"
              >
                <span>
                  {resource.displayName ?? resource.handle ?? resource.platformUserId} ·{' '}
                  {resource.platform}
                </span>
                <Button
                  size="sm"
                  disabled={busy || !activeConnectionId}
                  onClick={() =>
                    void run(
                      async () => {
                        await bindAuthorizationResource({
                          connectionId: activeConnectionId,
                          brandId,
                          creatorId: selectedCreator.id,
                          platform: resource.platform,
                          platformUserId: resource.platformUserId,
                        })
                        setMessage(t.creators.resourceBound)
                      },
                      t.creators.bindFailed,
                      t.creators.binding,
                      `bind-resource:${resource.platformUserId}`,
                    )
                  }
                >
                  {pendingKey === `bind-resource:${resource.platformUserId}`
                    ? t.creators.binding
                    : t.creators.bindResource}
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <section className="rounded-[var(--radius)] border border-border bg-surface p-4">
        <h3 className="text-sm font-semibold text-foreground">{t.creators.intelTitle}</h3>
        <p className="mt-1 text-xs text-muted-foreground">{t.creators.intelHint}</p>
        {capabilities ? (
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {capabilities.platforms.map((platform) => (
              <li
                key={platform.platform}
                className="rounded border border-border/70 px-3 py-2 text-sm"
              >
                <span className="font-medium">
                  {t.enums.platforms[platform.platform]}
                </span>
                <span className="ml-2 text-muted-foreground">
                  {platform.publicAccountDiscovery
                    ? t.creators.searchEnabled
                    : t.creators.searchDisabled}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <section className="rounded-[var(--radius)] border border-border bg-surface p-4">
        <h3 className="text-sm font-semibold text-foreground">{t.creators.urlImport}</h3>
        <div className="mt-3 flex flex-wrap gap-2">
          <input
            className="min-w-[240px] flex-1 rounded border border-border bg-background px-3 py-1.5 text-sm"
            placeholder={t.creators.urlPlaceholder}
            value={url}
            onChange={(event) => setUrl(event.target.value)}
          />
          <Button
            disabled={busy || !url.trim()}
            onClick={() =>
              void run(
                async () => {
                  await importCreatorDiscoveryUrl({ brandId, url: url.trim() })
                  setUrl('')
                  setMessage(t.creators.imported)
                },
                t.creators.importFailed,
                t.creators.importing,
                'import',
              )
            }
          >
            {pendingKey === 'import' ? t.creators.importing : t.creators.importUrl}
          </Button>
        </div>
      </section>

      <section className="rounded-[var(--radius)] border border-border bg-surface p-4">
        <h3 className="text-sm font-semibold text-foreground">
          {t.creators.youtubeSearch}
        </h3>
        <div className="mt-3 flex flex-wrap gap-2">
          <input
            className="min-w-[240px] flex-1 rounded border border-border bg-background px-3 py-1.5 text-sm"
            placeholder={t.creators.searchPlaceholder}
            value={query}
            disabled={!youtubeSearchEnabled}
            onChange={(event) => setQuery(event.target.value)}
          />
          <Button
            disabled={busy || !youtubeSearchEnabled || !query.trim()}
            onClick={() =>
              void run(
                async () => {
                  await searchCreatorDiscovery({
                    brandId,
                    platform: 'youtube',
                    query: query.trim(),
                    pageSize: 10,
                  })
                  setMessage(t.creators.imported)
                },
                t.creators.searchFailed,
                t.creators.searching,
                'search',
              )
            }
          >
            {pendingKey === 'search' ? t.creators.searching : t.creators.search}
          </Button>
        </div>
        {!youtubeSearchEnabled ? (
          <p className="mt-2 text-xs text-muted-foreground">
            {t.creators.searchUnavailable}
          </p>
        ) : null}
      </section>

      <section className="rounded-[var(--radius)] border border-border bg-surface p-4">
        <h3 className="text-sm font-semibold text-foreground">
          {t.creators.candidatesTitle}
        </h3>
        <p className="mt-1 text-xs text-muted-foreground">
          {t.creators.candidatesFilterHint}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <label className="text-xs text-muted-foreground" htmlFor="intel-accept-creator">
            {t.creators.bindCreator}
          </label>
          <select
            id="intel-accept-creator"
            className="rounded border border-border bg-background px-2 py-1.5 text-sm"
            value={acceptCreatorId}
            onChange={(event) => setAcceptCreatorId(event.target.value)}
          >
            <option value="">{t.creators.selectCreator}</option>
            {creators.map((creator) => (
              <option key={creator.id} value={creator.id}>
                {creator.name}
              </option>
            ))}
          </select>
        </div>
        <div className="mt-3 overflow-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-surface-muted/70 text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-2 py-2">{t.creators.columns.platform}</th>
                <th className="px-2 py-2">{t.creators.columns.name}</th>
                <th className="px-2 py-2">{t.creators.columns.creator}</th>
                <th className="px-2 py-2">{t.creators.columns.updated}</th>
                <th className="px-2 py-2">{t.creators.columns.actions}</th>
              </tr>
            </thead>
            <tbody>
              {visibleCandidates.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-2 py-4 text-muted-foreground">
                    {selectedCreator
                      ? t.creators.emptyCandidatesForCreator
                      : t.creators.emptyCandidates}
                  </td>
                </tr>
              ) : (
                visibleCandidates.map((candidate) => (
                  <tr key={candidate.id} className="border-t border-border/70">
                    <td className="px-2 py-2">
                      {t.enums.platforms[
                        candidate.platform as keyof typeof t.enums.platforms
                      ] ?? candidate.platform}
                    </td>
                    <td className="px-2 py-2">
                      <div className="font-medium">
                        {candidate.displayName ??
                          candidate.handle ??
                          candidate.platformUserId ??
                          '—'}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {candidate.profileUrl}
                      </div>
                    </td>
                    <td className="px-2 py-2 text-muted-foreground">
                      {candidate.status === 'accepted'
                        ? creatorNameForCandidate(candidate)
                        : t.creators.unboundCreator}
                    </td>
                    <td className="px-2 py-2 text-muted-foreground">
                      {candidate.status === 'pending'
                        ? t.creators.pending
                        : candidate.status === 'accepted'
                          ? t.creators.statusAccepted
                          : t.creators.statusRejected}
                    </td>
                    <td className="px-2 py-2">
                      <div className="flex flex-wrap gap-1">
                        {candidate.status === 'pending' ? (
                          <>
                            <Button
                              size="sm"
                              disabled={busy || !acceptCreatorId}
                              onClick={() =>
                                void run(
                                  async () => {
                                    await acceptCreatorDiscoveryCandidate({
                                      id: candidate.id,
                                      brandId,
                                      creatorId: acceptCreatorId,
                                    })
                                    onSelectCreator(acceptCreatorId)
                                    setMessage(t.creators.accepted)
                                  },
                                  t.creators.acceptFailed,
                                  t.creators.accepting,
                                  `accept:${candidate.id}`,
                                )
                              }
                            >
                              {pendingKey === `accept:${candidate.id}`
                                ? t.creators.accepting
                                : t.creators.accept}
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busy}
                              onClick={() =>
                                void run(
                                  async () => {
                                    await rejectCreatorDiscoveryCandidate({
                                      id: candidate.id,
                                      brandId,
                                    })
                                    setMessage(t.creators.rejected)
                                  },
                                  t.creators.rejectFailed,
                                  t.creators.rejecting,
                                  `reject:${candidate.id}`,
                                )
                              }
                            >
                              {pendingKey === `reject:${candidate.id}`
                                ? t.creators.rejecting
                                : t.creators.reject}
                            </Button>
                          </>
                        ) : null}
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-danger hover:bg-danger/10"
                          disabled={busy}
                          onClick={() => {
                            if (!window.confirm(t.creators.confirmDeleteCandidate)) return
                            void run(
                              async () => {
                                await deleteCreatorDiscoveryCandidate({
                                  id: candidate.id,
                                  brandId,
                                })
                                setMessage(t.creators.candidateDeleted)
                              },
                              t.creators.deleteCandidateFailed,
                              t.creators.deletingCandidate,
                              `delete-candidate:${candidate.id}`,
                            )
                          }}
                        >
                          {pendingKey === `delete-candidate:${candidate.id}`
                            ? t.creators.deletingCandidate
                            : t.creators.deleteCandidate}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-[var(--radius)] border border-border bg-surface p-4">
        <h3 className="text-sm font-semibold text-foreground">
          {t.creators.syncHistory}
        </h3>
        <p className="mt-1 text-xs text-muted-foreground">{t.creators.syncHistoryHint}</p>
        {jobs.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">
            {t.creators.syncHistoryEmpty}
          </p>
        ) : (
          <ul className="mt-3 space-y-2">
            {jobs.map((job) => (
              <li
                key={job.id}
                className="rounded border border-border/70 px-3 py-2 text-sm"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{jobStatusLabel(job.status)}</span>
                  <span className="text-muted-foreground">
                    {job.platform ?? '—'} · {job.createdAt ?? '—'}
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => {
                      setSelectedJobId(job.id)
                      setLogs([])
                      setLogsLoading(true)
                      void run(
                        async () => {
                          const nextLogs = await listCreatorSyncJobLogs({
                            jobId: job.id,
                            brandId,
                          })
                          setLogs(nextLogs)
                          setMessage(t.creators.logsLoaded)
                        },
                        t.creators.syncLogsFailed,
                        t.creators.viewingLogs,
                        `logs:${job.id}`,
                      ).finally(() => setLogsLoading(false))
                    }}
                  >
                    {pendingKey === `logs:${job.id}`
                      ? t.creators.viewingLogs
                      : t.creators.viewLogs}
                  </Button>
                  {job.status === 'failed' || job.status === 'blocked' ? (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() =>
                        void run(
                          async () => {
                            const retried = await retryCreatorSyncJob({
                              jobId: job.id,
                              brandId,
                            })
                            const settled = await settleSyncJob(retried)
                            setSelectedJobId(settled.id)
                            setMessage(syncResultMessage(settled))
                          },
                          t.creators.syncFailed,
                          t.creators.syncInProgress,
                          `retry:${job.id}`,
                        )
                      }
                    >
                      {pendingKey === `retry:${job.id}`
                        ? t.creators.retrying
                        : t.creators.retrySync}
                    </Button>
                  ) : null}
                </div>
                {localizeJobError(job.errorMessage) ? (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {localizeJobError(job.errorMessage)}
                  </p>
                ) : null}
                {selectedJobId === job.id ? (
                  <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
                    {logsLoading ? (
                      <li>{t.creators.viewingLogs}</li>
                    ) : logs.length === 0 ? (
                      <li>{t.creators.syncLogsEmpty}</li>
                    ) : (
                      logs.map((log) => (
                        <li key={log.id}>
                          {log.createdAt} · {log.level} · {log.message}
                          {log.code ? ` · ${log.code}` : ''}
                        </li>
                      ))
                    )}
                  </ul>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-[var(--radius)] border border-border bg-surface p-4">
        <h3 className="text-sm font-semibold text-foreground">
          {t.creators.contentLibrary}
        </h3>
        {contents.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">
            {t.creators.contentLibraryEmpty}
          </p>
        ) : (
          <ul className="mt-3 space-y-2">
            {contents.map((content) => (
              <li
                key={content.id}
                className="rounded border border-border/70 px-3 py-2 text-sm"
              >
                <div className="font-medium">
                  {content.title ?? content.permalink ?? content.id}
                </div>
                {content.permalink ? (
                  <a
                    className="mt-1 block break-all text-xs text-primary underline"
                    href={content.permalink}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {content.permalink}
                  </a>
                ) : null}
                <div className="text-xs text-muted-foreground">
                  {t.creators.columns.platform}: {content.platform} ·{' '}
                  {t.planner.columns.publishedAt}: {content.publishedAt ?? '—'} ·{' '}
                  {t.analytics.rank.views}: {content.views ?? '—'} ·{' '}
                  {t.analytics.rank.engagements}: {content.likes ?? '—'}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </section>
  )
}

function PublicProfileSummary({
  displayName,
  handle,
  profileUrl,
  avatarUrl,
  bio,
  followerCount,
  followingCount,
  contentCount,
  verified,
  fetchStatus,
  missingFields,
  failureReason,
  labels,
}: {
  displayName: string | null | undefined
  handle: string | null | undefined
  profileUrl: string | null | undefined
  avatarUrl: string | null
  bio: string | null
  followerCount: number | null
  followingCount: number | null
  contentCount: number | null
  verified: boolean | null
  fetchStatus: string | null
  missingFields: string[]
  failureReason: string | null
  labels: {
    followers: string
    following: string
    posts: string
    verifiedAccount: string
    profileMissing: string
    profileFieldDisplayName: string
    profileFieldAvatar: string
    profileFieldBio: string
    profilePartial: string
    profileLoginRequired: string
    profileFetchFailed: string
    profileSaved: string
  }
}) {
  const fieldLabels: Record<string, string> = {
    displayName: labels.profileFieldDisplayName,
    avatarUrl: labels.profileFieldAvatar,
    bio: labels.profileFieldBio,
    followerCount: labels.followers,
    followingCount: labels.following,
    contentCount: labels.posts,
  }
  const statusText =
    fetchStatus === 'ok'
      ? labels.profileSaved
      : fetchStatus === 'partial'
        ? labels.profilePartial
        : fetchStatus === 'login_required'
          ? labels.profileLoginRequired
          : fetchStatus === 'failed'
            ? labels.profileFetchFailed
            : null
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null)
  return (
    <div className="mt-2 flex gap-3 text-xs text-muted-foreground">
      {avatarUrl && failedAvatarUrl !== avatarUrl ? (
        <img
          src={avatarUrl}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setFailedAvatarUrl(avatarUrl)}
          className="h-10 w-10 rounded-full border border-border object-cover"
        />
      ) : null}
      <div className="min-w-0 space-y-1">
        <div className="text-sm text-foreground">
          {displayName ?? handle ?? '—'}
          {verified ? ` · ${labels.verifiedAccount}` : ''}
        </div>
        <div>
          {handle ?? '—'} · {profileUrl ?? '—'}
        </div>
        {bio ? <div>{bio}</div> : null}
        <div>
          {labels.followers}: {followerCount ?? '—'} · {labels.following}:{' '}
          {followingCount ?? '—'} · {labels.posts}: {contentCount ?? '—'}
        </div>
        {statusText ? <div>{statusText}</div> : null}
        {missingFields.length > 0 ? (
          <div>
            {labels.profileMissing}:{' '}
            {missingFields.map((field) => fieldLabels[field] ?? field).join('、')}
          </div>
        ) : null}
        {failureReason && !statusText ? <div>{failureReason}</div> : null}
      </div>
    </div>
  )
}
