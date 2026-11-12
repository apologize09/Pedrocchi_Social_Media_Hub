import { describe, expect, it } from 'vitest'

import { autoMapColumns } from '@/application/import/mapColumns'
import {
  buildImportTemplateCsv,
  IMPORT_TEMPLATE_HEADERS,
} from '@/application/import/importTemplate'
import {
  expandMultiPlatformImportRows,
  normalizeImportRows,
} from '@/application/import/validateImport'
import { parseCsvText } from '@/infrastructure/importers/parseTabular'

describe('import template', () => {
  it('builds a CSV that auto-maps and validates sample rows', () => {
    const csv = buildImportTemplateCsv()
    expect(csv.split(/\r?\n/)[0]).toBe(IMPORT_TEMPLATE_HEADERS.join(','))
    expect(csv).not.toMatch(/(^|,)platform(,|\r|\n)/)
    expect(csv).toContain('platforms')

    const workbook = parseCsvText(csv)
    const mapping = autoMapColumns(workbook.sheets[0]!.headers)
    expect(mapping.platforms).toBe('platforms')
    expect(mapping.title).toBe('title')

    const rows = expandMultiPlatformImportRows(
      normalizeImportRows(workbook.sheets[0]!.rows, mapping),
    )
    expect(rows.some((row) => row.platform === 'instagram')).toBe(true)
    expect(rows.filter((row) => row.importKey === 'sample-multi-1')).toHaveLength(2)
    expect(rows.every((row) => !row.issues.some((issue) => issue.level === 'error'))).toBe(true)
  })
})
