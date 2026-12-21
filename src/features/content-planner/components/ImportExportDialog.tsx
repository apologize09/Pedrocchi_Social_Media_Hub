import { useMemo, useRef, useState } from 'react'

import { getLocalRepositories } from '@/app/services'
import {
  downloadBlob,
  exportPostsToCsv,
  exportPostsToXlsx,
  summarizeExportPosts,
} from '@/application/export/exportPosts'
import { commitImport } from '@/application/import/commitImport'
import {
  buildImportTemplateCsv,
  IMPORT_TEMPLATE_FILENAME,
} from '@/application/import/importTemplate'
import { detectDuplicates } from '@/application/import/detectDuplicates'
import { autoMapColumns, type ColumnMapping } from '@/application/import/mapColumns'
import type { DuplicateStrategy, ImportPreview, NormalizedImportRow } from '@/application/import/types'
import {
  expandMultiPlatformImportRows,
  normalizeImportRows,
} from '@/application/import/validateImport'
import { Button } from '@/components/ui/button'
import type { Campaign, Creator, MetricSnapshot, Post } from '@/domain/entities'
import { IMPORT_POST_FIELDS } from '@/domain/import/fields'
import { parseImportFile, type ParsedWorkbook } from '@/infrastructure/importers/parseTabular'
import { useLocale } from '@/i18n/useLocale'
import { useEscapeKey } from '@/lib/useEscapeKey'
import { useFocusTrap } from '@/lib/useFocusTrap'

interface ImportExportDialogProps {
  open: boolean
  onClose: () => void
  workspaceId: string
  brandId: string
  timezone: string
  /** Posts used for export (typically current filtered view). */
  exportPosts: Post[]
  /** All non-deleted posts used for duplicate detection. */
  existingPosts: Post[]
  creators: Creator[]
  campaigns: Campaign[]
  snapshots: MetricSnapshot[]
  onImported: () => Promise<void>
}

export function ImportExportDialog({
  open,
  onClose,
  workspaceId,
  brandId,
  timezone,
  exportPosts,
  existingPosts,
  creators,
  campaigns,
  snapshots,
  onImported,
}: ImportExportDialogProps) {
  const { t } = useLocale()
  const panelRef = useRef<HTMLDivElement>(null)
  const [workbook, setWorkbook] = useState<ParsedWorkbook | null>(null)
  const [sheetIndex, setSheetIndex] = useState(0)
  const [mapping, setMapping] = useState<ColumnMapping>({})
  const [strategy, setStrategy] = useState<DuplicateStrategy>('skip')
  const [preview, setPreview] = useState<ImportPreview | null>(null)
  const [rows, setRows] = useState<NormalizedImportRow[]>([])
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [rejectedCsv, setRejectedCsv] = useState<string | null>(null)

  useFocusTrap(open, panelRef)
  useEscapeKey(open, onClose)

  const activeSheet = workbook?.sheets[sheetIndex]
  const previewRows = useMemo(() => rows.slice(0, 5), [rows])
  const exportSummary = useMemo(() => summarizeExportPosts(exportPosts), [exportPosts])

  if (!open) return null

  function rebuildPreview(book: ParsedWorkbook, index: number, nextMapping: ColumnMapping) {
    const sheet = book.sheets[index]
    if (!sheet) return
    const normalized = expandMultiPlatformImportRows(
      normalizeImportRows(sheet.rows, nextMapping, timezone),
    )
    const withDuplicates = detectDuplicates(normalized, existingPosts, timezone)
    setRows(withDuplicates)
    setPreview({
      totalRows: withDuplicates.length,
      validRows: withDuplicates.filter((row) => !row.issues.some((issue) => issue.level === 'error'))
        .length,
      errorRows: withDuplicates.filter((row) => row.issues.some((issue) => issue.level === 'error'))
        .length,
      warningRows: withDuplicates.filter((row) =>
        row.issues.some((issue) => issue.level === 'warning'),
      ).length,
      duplicateRows: withDuplicates.filter((row) => Boolean(row.match)).length,
      rows: withDuplicates,
    })
  }

  async function handleFile(file: File | null) {
    setError(null)
    setMessage(null)
    setRejectedCsv(null)
    setPreview(null)
    setRows([])
    if (!file) return
    try {
      const parsed = await parseImportFile(file)
      setWorkbook(parsed)
      setSheetIndex(0)
      const nextMapping = autoMapColumns(parsed.sheets[0]?.headers ?? [])
      setMapping(nextMapping)
      rebuildPreview(parsed, 0, nextMapping)
    } catch (err) {
      setError(err instanceof Error ? err.message : t.ie.invalidFile)
    }
  }

  async function handleConfirmImport() {
    if (!preview) return
    setBusy(true)
    setError(null)
    try {
      const result = await commitImport({
        repos: getLocalRepositories(),
        workspaceId,
        brandId,
        rows,
        strategy,
        confirmed: true,
      })
      setRejectedCsv(result.rejectedCsv)
      setMessage(
        `${t.ie.importDone}: +${result.created} / ~${result.updated} / skip ${result.skipped} / reject ${result.rejected}`,
      )
      await onImported()
    } catch (err) {
      setError(err instanceof Error ? err.message : t.ie.importFailed)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button type="button" className="absolute inset-0 bg-foreground/30" onClick={onClose} />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={t.ie.title}
        tabIndex={-1}
        className="relative z-10 max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-[var(--radius)] border border-border bg-surface p-5 shadow-xl outline-none"
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            onClose()
          }
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold text-foreground">{t.ie.title}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{t.ie.subtitle}</p>
          </div>
          <Button variant="ghost" onClick={onClose}>
            {t.ie.close}
          </Button>
        </div>

        <div className="mt-5 grid gap-4 lg:grid-cols-2">
          <section className="rounded-[var(--radius)] border border-border p-4">
            <h4 className="text-sm font-semibold text-foreground">{t.ie.exportTitle}</h4>
            <p className="mt-1 text-xs text-muted-foreground">{t.ie.exportHint}</p>
            <p className="mt-2 text-xs text-muted-foreground">
              {t.ie.exportSummary
                .replace('{contents}', String(exportSummary.contentCount))
                .replace('{posts}', String(exportSummary.platformPostCount))}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={exportPosts.length === 0}
                onClick={() => {
                  const csv = exportPostsToCsv(exportPosts, creators, campaigns, snapshots)
                  downloadBlob(
                    `pedrocchi-posts-${new Date().toISOString().slice(0, 10)}.csv`,
                    new Blob([csv], { type: 'text/csv;charset=utf-8' }),
                  )
                }}
              >
                {t.ie.exportCsv}
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={exportPosts.length === 0}
                onClick={() => {
                  const buffer = exportPostsToXlsx(exportPosts, creators, campaigns, snapshots)
                  downloadBlob(
                    `pedrocchi-posts-${new Date().toISOString().slice(0, 10)}.xlsx`,
                    new Blob([new Uint8Array(buffer)], {
                      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                    }),
                  )
                }}
              >
                {t.ie.exportXlsx}
              </Button>
            </div>
          </section>

          <section className="rounded-[var(--radius)] border border-border p-4">
            <h4 className="text-sm font-semibold text-foreground">{t.ie.importTitle}</h4>
            <p className="mt-1 text-xs text-muted-foreground">{t.ie.importHint}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  downloadBlob(
                    IMPORT_TEMPLATE_FILENAME,
                    new Blob([buildImportTemplateCsv()], {
                      type: 'text/csv;charset=utf-8',
                    }),
                  )
                }
              >
                {t.ie.downloadTemplate}
              </Button>
            </div>
            <input
              className="mt-3 block w-full text-sm"
              type="file"
              accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={(event) => void handleFile(event.target.files?.[0] ?? null)}
            />
          </section>
        </div>

        {workbook && activeSheet && (
          <div className="mt-5 space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <label className="text-sm text-muted-foreground">
                {t.ie.sheet}
                <select
                  className="ml-2 rounded border border-border bg-background px-2 py-1 text-foreground"
                  value={sheetIndex}
                  onChange={(event) => {
                    const nextIndex = Number(event.target.value)
                    setSheetIndex(nextIndex)
                    const nextMapping = autoMapColumns(workbook.sheets[nextIndex]?.headers ?? [])
                    setMapping(nextMapping)
                    rebuildPreview(workbook, nextIndex, nextMapping)
                  }}
                >
                  {workbook.sheets.map((sheet, index) => (
                    <option key={sheet.name} value={index}>
                      {sheet.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-sm text-muted-foreground">
                {t.ie.duplicateStrategy}
                <select
                  className="ml-2 rounded border border-border bg-background px-2 py-1 text-foreground"
                  value={strategy}
                  onChange={(event) => setStrategy(event.target.value as DuplicateStrategy)}
                >
                  <option value="skip">{t.ie.strategySkip}</option>
                  <option value="update">{t.ie.strategyUpdate}</option>
                  <option value="create">{t.ie.strategyCreate}</option>
                </select>
              </label>
            </div>

            <div className="overflow-auto rounded border border-border">
              <table className="min-w-full text-xs">
                <thead className="bg-surface-muted text-left">
                  <tr>
                    <th className="px-2 py-1">{t.ie.field}</th>
                    <th className="px-2 py-1">{t.ie.sourceColumn}</th>
                  </tr>
                </thead>
                <tbody>
                  {IMPORT_POST_FIELDS.map((field) => (
                    <tr key={field} className="border-t border-border/70">
                      <td className="px-2 py-1 font-medium">{field}</td>
                      <td className="px-2 py-1">
                        <select
                          className="w-full rounded border border-border bg-background px-1 py-0.5"
                          value={mapping[field] ?? ''}
                          onChange={(event) => {
                            const next: ColumnMapping = {
                              ...mapping,
                              [field]: event.target.value || undefined,
                            }
                            if (!event.target.value) delete next[field]
                            setMapping(next)
                            rebuildPreview(workbook, sheetIndex, next)
                          }}
                        >
                          <option value="">—</option>
                          {activeSheet.headers.map((header) => (
                            <option key={header} value={header}>
                              {header}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {preview && (
              <div className="rounded border border-dashed border-border p-3 text-sm">
                <p className="font-medium text-foreground">{t.ie.previewTitle}</p>
                <ul className="mt-2 space-y-1 text-muted-foreground">
                  <li>
                    {t.ie.totalRows}: {preview.totalRows}
                  </li>
                  <li>
                    {t.ie.validRows}: {preview.validRows}
                  </li>
                  <li>
                    {t.ie.errorRows}: {preview.errorRows}
                  </li>
                  <li>
                    {t.ie.warningRows}: {preview.warningRows}
                  </li>
                  <li>
                    {t.ie.duplicateRows}: {preview.duplicateRows}
                  </li>
                </ul>

                <div className="mt-3 overflow-auto">
                  <table className="min-w-full text-xs">
                    <thead>
                      <tr className="text-left text-muted-foreground">
                        <th className="px-2 py-1">#</th>
                        <th className="px-2 py-1">title</th>
                        <th className="px-2 py-1">platform</th>
                        <th className="px-2 py-1">group</th>
                        <th className="px-2 py-1">issues</th>
                        <th className="px-2 py-1">match</th>
                      </tr>
                    </thead>
                    <tbody>
                      {previewRows.map((row) => (
                        <tr
                          key={`${row.rowNumber}-${row.platform ?? 'none'}`}
                          className="border-t border-border/60"
                        >
                          <td className="px-2 py-1">{row.rowNumber}</td>
                          <td className="px-2 py-1">{row.title ?? '—'}</td>
                          <td className="px-2 py-1">{row.platform ?? '—'}</td>
                          <td className="px-2 py-1">
                            {row.contentGroupId ?? row.provisionalGroupKey ?? '—'}
                          </td>
                          <td className="px-2 py-1">
                            {row.issues.map((issue) => issue.message).join('; ') || '—'}
                          </td>
                          <td className="px-2 py-1">{row.match?.reason ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    disabled={busy || preview.validRows === 0}
                    onClick={() => void handleConfirmImport()}
                  >
                    {t.ie.confirmImport}
                  </Button>
                  {rejectedCsv && (
                    <Button
                      variant="outline"
                      onClick={() =>
                        downloadBlob(
                          'rejected-rows.csv',
                          new Blob([rejectedCsv], { type: 'text/csv;charset=utf-8' }),
                        )
                      }
                    >
                      {t.ie.downloadRejected}
                    </Button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {message && <p className="mt-4 text-sm text-success">{message}</p>}
        {error && <p className="mt-4 text-sm text-danger">{error}</p>}
        <p className="mt-3 text-xs text-muted-foreground">{t.ie.safetyNote}</p>
      </div>
    </div>
  )
}
