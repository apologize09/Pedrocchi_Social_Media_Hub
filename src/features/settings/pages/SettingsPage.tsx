import { useRef, useState } from 'react'

import { getLocalRepositories } from '@/app/services'
import {
  exportWorkspaceBackupJson,
  restoreWorkspaceBackup,
  validateBackupPayload,
  type BackupPreview,
} from '@/application/backup/workspaceBackup'
import { seedDemoData } from '@/application/demo/seedDemoData'
import type { WorkspaceBackup } from '@/domain/schemas/entities'
import { Button } from '@/components/ui/button'
import { useWorkspaceBootstrap } from '@/hooks/useWorkspaceBootstrap'
import { useLocale } from '@/i18n/useLocale'

export function SettingsPage() {
  const { t } = useLocale()
  const bootstrap = useWorkspaceBootstrap()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pendingBackup, setPendingBackup] = useState<WorkspaceBackup | null>(null)
  const [preview, setPreview] = useState<BackupPreview | null>(null)
  const [busy, setBusy] = useState(false)

  async function handleExport() {
    setBusy(true)
    setError(null)
    try {
      const json = await exportWorkspaceBackupJson(getLocalRepositories())
      const blob = new Blob([json], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `pedrocchi-backup-${new Date().toISOString().slice(0, 10)}.json`
      anchor.click()
      URL.revokeObjectURL(url)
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
    if (!file) return

    try {
      const text = await file.text()
      const parsedJson: unknown = JSON.parse(text)
      const validated = validateBackupPayload(parsedJson)
      if (!validated.ok) {
        setError(`${t.settings.invalidBackup}: ${validated.error}`)
        return
      }
      setPendingBackup(validated.backup)
      setPreview(validated.preview)
    } catch (err) {
      setError(err instanceof Error ? err.message : t.settings.invalidBackup)
    }
  }

  async function handleConfirmRestore() {
    if (!pendingBackup) return
    setBusy(true)
    setError(null)
    try {
      await restoreWorkspaceBackup(getLocalRepositories(), pendingBackup, true)
      setMessage(t.settings.restoreSuccess)
      setPendingBackup(null)
      setPreview(null)
      window.location.reload()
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
              <dd className="mt-1 font-medium text-foreground">
                {bootstrap.data.workspace.timezone}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{t.settings.weekStartLabel}</dt>
              <dd className="mt-1 font-medium text-foreground">
                {bootstrap.data.workspace.weekStartDay === 1
                  ? t.settings.monday
                  : t.settings.sunday}
              </dd>
            </div>
          </dl>
        )}
      </div>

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
                {t.settings.exportedAt}: {preview.exportedAt}
              </li>
              <li>
                {t.settings.workspaceLabel}: {preview.workspaceName}
              </li>
              <li>
                {t.settings.counts}: posts {preview.counts.posts}, metrics{' '}
                {preview.counts.metricSnapshots}, creators {preview.counts.creators}, campaigns{' '}
                {preview.counts.campaigns}
              </li>
            </ul>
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
