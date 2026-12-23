import { useMemo, useRef, useState } from 'react'

import { getLocalRepositories } from '@/app/services'
import {
  exportWorkspaceBackupJson,
  restoreWorkspaceBackup,
  validateBackupPayload,
  type BackupPreview,
} from '@/application/backup/workspaceBackup'
import { seedDemoData } from '@/application/demo/seedDemoData'
import { downloadBlob } from '@/application/export/exportPosts'
import { Button } from '@/components/ui/button'
import { nowIso } from '@/domain/ids'
import type { AnyWorkspaceBackup, BackupCounts } from '@/domain/schemas/entities'
import {
  isValidTimeZone,
  listSupportedTimeZones,
  resolveTimeZone,
} from '@/domain/time/zoned'
import {
  invalidateWorkspaceBootstrap,
  useWorkspaceBootstrap,
} from '@/hooks/useWorkspaceBootstrap'
import { useLocale } from '@/i18n/useLocale'

import { PlatformOauthSettingsPanel } from '../components/PlatformOauthSettingsPanel'

function formatCounts(counts: BackupCounts): string {
  return `posts ${counts.posts}, metrics ${counts.metricSnapshots}, creators ${counts.creators}, campaigns ${counts.campaigns}`
}

export function SettingsPage() {
  const { t } = useLocale()
  const bootstrap = useWorkspaceBootstrap()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pendingBackup, setPendingBackup] = useState<AnyWorkspaceBackup | null>(null)
  const [preview, setPreview] = useState<BackupPreview | null>(null)
  const [currentCounts, setCurrentCounts] = useState<BackupCounts | null>(null)
  const [busy, setBusy] = useState(false)
  const [timezoneDraft, setTimezoneDraft] = useState<string | null>(null)
  const [weekStartDraft, setWeekStartDraft] = useState<0 | 1 | null>(null)
  const timeZones = useMemo(() => listSupportedTimeZones(), [])
  const timezoneValue =
    timezoneDraft ?? resolveTimeZone(bootstrap.data?.workspace.timezone)
  const weekStartValue =
    weekStartDraft ?? (bootstrap.data?.workspace.weekStartDay === 0 ? 0 : 1)

  async function handleSaveWorkspace() {
    if (!bootstrap.data) return
    if (!isValidTimeZone(timezoneValue)) {
      setError(t.settings.invalidTimezone)
      return
    }
    setBusy(true)
    setError(null)
    try {
      await getLocalRepositories().workspaces.upsert({
        ...bootstrap.data.workspace,
        timezone: timezoneValue,
        weekStartDay: weekStartValue,
        updatedAt: nowIso(),
      })
      invalidateWorkspaceBootstrap()
      setMessage(t.settings.workspaceSaved)
      window.setTimeout(() => {
        window.location.reload()
      }, 400)
    } catch (err) {
      setError(err instanceof Error ? err.message : t.settings.invalidTimezone)
    } finally {
      setBusy(false)
    }
  }

  async function handleExport() {
    setBusy(true)
    setError(null)
    try {
      const json = await exportWorkspaceBackupJson(getLocalRepositories())
      downloadBlob(
        `pedrocchi-backup-${new Date().toISOString().slice(0, 10)}.json`,
        new Blob([json], { type: 'application/json' }),
      )
      setMessage(t.settings.exportSuccess)
    } catch (err) {
      setError(err instanceof Error ? err.message : t.settings.invalidBackup)
    } finally {
      setBusy(false)
    }
  }

  async function handleFileSelected(file: File | null) {
    setMessage(null)
    setError(null)
    setPendingBackup(null)
    setPreview(null)
    setCurrentCounts(null)
    if (!file) return

    try {
      const text = await file.text()
      const parsedJson: unknown = JSON.parse(text)
      const validated = await validateBackupPayload(parsedJson)
      if (!validated.ok) {
        setError(`${t.settings.invalidBackup}: ${validated.error}`)
        return
      }
      const current = await getLocalRepositories().backup.exportBackup()
      setPendingBackup(validated.backup)
      setPreview(validated.preview)
      setCurrentCounts({
        brands: current.brands.length,
        posts: current.posts.length,
        metricSnapshots: current.metricSnapshots.length,
        creators: current.creators.length,
        campaigns: current.campaigns.length,
        assets: current.assets.length,
        tags: current.tags.length,
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : t.settings.invalidBackup)
    }
  }

  async function handleConfirmRestore() {
    if (!pendingBackup) return
    setBusy(true)
    setError(null)
    try {
      const repos = getLocalRepositories()
      const preRestoreJson = await exportWorkspaceBackupJson(repos)
      downloadBlob(
        `pedrocchi-pre-restore-${new Date().toISOString().slice(0, 10)}.json`,
        new Blob([preRestoreJson], { type: 'application/json' }),
      )
      await restoreWorkspaceBackup(repos, pendingBackup, true)
      setMessage(`${t.settings.restoreSuccess} · ${t.settings.preRestoreDownloaded}`)
      setPendingBackup(null)
      setPreview(null)
      setCurrentCounts(null)
      window.setTimeout(() => {
        window.location.reload()
      }, 600)
    } catch (err) {
      setError(err instanceof Error ? err.message : t.settings.invalidBackup)
    } finally {
      setBusy(false)
    }
  }

  async function handleLoadDemo() {
    if (!bootstrap.data) return
    if (!window.confirm(t.settings.confirmLoadDemo)) return
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      const result = await seedDemoData(getLocalRepositories(), {
        workspaceId: bootstrap.data.workspace.id,
        brandId: bootstrap.data.brand.id,
        confirmed: true,
      })
      if (result.skipped) {
        setMessage(`${t.settings.demoSkipped}${result.reason ? `: ${result.reason}` : ''}`)
        return
      }
      setMessage(
        `${t.settings.demoLoaded}: +${result.posts} posts / ${result.metricSnapshots} metrics / ${result.creators} creators`,
      )
      window.setTimeout(() => {
        window.location.reload()
      }, 600)
    } catch (err) {
      setError(err instanceof Error ? err.message : t.settings.demoFailed)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="mx-auto max-w-3xl space-y-8">
      <header>
        <h2 className="text-2xl font-semibold tracking-tight text-foreground">
          {t.pages.settings.title}
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">{t.pages.settings.description}</p>
      </header>

      <div className="rounded-[var(--radius)] border border-border bg-surface p-5">
        <h3 className="text-sm font-semibold text-foreground">{t.settings.workspaceSection}</h3>
        {bootstrap.status === 'loading' && (
          <p className="mt-3 text-sm text-muted-foreground">{t.loadingWorkspace}</p>
        )}
        {bootstrap.status === 'error' && (
          <p className="mt-3 text-sm text-danger">
            {t.bootstrapError}: {bootstrap.error}
          </p>
        )}
        {bootstrap.status === 'ready' && bootstrap.data && (
          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground">{t.settings.workspaceLabel}</dt>
              <dd className="mt-1 font-medium text-foreground">
                {bootstrap.data.workspace.name}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{t.settings.brandLabel}</dt>
              <dd className="mt-1 font-medium text-foreground">{bootstrap.data.brand.name}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{t.settings.timezoneLabel}</dt>
              <dd className="mt-1">
                <select
                  className="w-full rounded border border-border bg-background px-2 py-1 font-medium text-foreground"
                  value={timezoneValue}
                  onChange={(event) => setTimezoneDraft(event.target.value)}
                >
                  {timeZones.map((zone) => (
                    <option key={zone} value={zone}>
                      {zone}
                    </option>
                  ))}
                </select>
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{t.settings.weekStartLabel}</dt>
              <dd className="mt-1">
                <select
                  className="w-full rounded border border-border bg-background px-2 py-1 font-medium text-foreground"
                  value={weekStartValue}
                  onChange={(event) =>
                    setWeekStartDraft(event.target.value === '0' ? 0 : 1)
                  }
                >
                  <option value={1}>{t.settings.monday}</option>
                  <option value={0}>{t.settings.sunday}</option>
                </select>
              </dd>
            </div>
          </dl>
        )}
        {bootstrap.status === 'ready' && bootstrap.data && (
          <div className="mt-4 space-y-2">
            <p className="text-sm text-muted-foreground">{t.settings.timezoneHint}</p>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => void handleSaveWorkspace()}
            >
              {t.settings.saveWorkspace}
            </Button>
          </div>
        )}
      </div>

      <PlatformOauthSettingsPanel />

      <div className="rounded-[var(--radius)] border border-border bg-surface p-5">
        <h3 className="text-sm font-semibold text-foreground">{t.settings.demoSection}</h3>
        <p className="mt-2 text-sm text-muted-foreground">{t.settings.demoWarning}</p>
        <div className="mt-4">
          <Button
            variant="outline"
            disabled={busy || bootstrap.status !== 'ready'}
            onClick={() => void handleLoadDemo()}
          >
            {t.settings.loadDemo}
          </Button>
        </div>
      </div>

      <div className="rounded-[var(--radius)] border border-border bg-surface p-5">
        <h3 className="text-sm font-semibold text-foreground">{t.settings.backupSection}</h3>
        <p className="mt-2 text-sm text-muted-foreground">{t.settings.backupWarning}</p>

        <div className="mt-4 flex flex-wrap gap-2">
          <Button onClick={() => void handleExport()} disabled={busy}>
            {t.settings.exportBackup}
          </Button>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
          >
            {t.settings.chooseBackup}
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0] ?? null
              void handleFileSelected(file)
              event.target.value = ''
            }}
          />
        </div>

        {preview && pendingBackup && (
          <div className="mt-5 rounded-[var(--radius)] border border-dashed border-border bg-background p-4">
            <p className="text-sm font-medium text-foreground">{t.settings.previewTitle}</p>
            <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
              <li>
                {t.settings.schemaVersion}: {preview.schemaVersion}
              </li>
              <li>
                {t.settings.appVersion}: {preview.appVersion ?? '—'}
              </li>
              <li>
                {t.settings.exportedAt}: {preview.exportedAt}
              </li>
              <li>
                {t.settings.workspaceLabel}: {preview.workspaceName}
              </li>
              <li>
                {t.settings.checksum}:{' '}
                {preview.checksumVerified
                  ? t.settings.checksumVerified
                  : t.settings.checksumLegacy}
              </li>
              <li>
                {t.settings.counts}: {formatCounts(preview.counts)}
              </li>
              {currentCounts && (
                <li>
                  {t.settings.currentCounts}: {formatCounts(currentCounts)}
                </li>
              )}
            </ul>
            <p className="mt-3 text-sm text-muted-foreground">{t.settings.replaceWarning}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button onClick={() => void handleConfirmRestore()} disabled={busy}>
                {t.settings.confirmRestore}
              </Button>
              <Button
                variant="ghost"
                disabled={busy}
                onClick={() => {
                  setPendingBackup(null)
                  setPreview(null)
                  setCurrentCounts(null)
                }}
              >
                {t.settings.cancelRestore}
              </Button>
            </div>
          </div>
        )}

        {message && <p className="mt-4 text-sm text-success">{message}</p>}
        {error && <p className="mt-4 text-sm text-danger">{error}</p>}
      </div>
    </section>
  )
}
