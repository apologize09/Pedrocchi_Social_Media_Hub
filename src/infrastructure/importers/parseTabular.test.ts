import * as XLSX from 'xlsx'
import { describe, expect, it } from 'vitest'

import { parseCsvText, parseImportFile } from '@/infrastructure/importers/parseTabular'

describe('parseTabular', () => {
  it('parses quoted commas and multiline CSV cells', () => {
    const csv = 'title,caption\n"A, B","line1\nline2"\n'
    const workbook = parseCsvText(csv)
    expect(workbook.sheets[0].rows[0]).toMatchObject({
      title: 'A, B',
      caption: 'line1\nline2',
    })
  })

  it('restores spreadsheet cells that were prefixed against formula injection', () => {
    const csv = "title,caption\n'=1+1,'@SUM(A1)\n"
    const workbook = parseCsvText(csv)
    expect(workbook.sheets[0].rows[0]).toMatchObject({
      title: '=1+1',
      caption: '@SUM(A1)',
    })
  })

  it('parses XLSX and exposes multiple sheets', async () => {
    const workbook = XLSX.utils.book_new()
    const sheetA = XLSX.utils.aoa_to_sheet([
      ['title', 'platform'],
      ['Post A', 'instagram'],
    ])
    const sheetB = XLSX.utils.aoa_to_sheet([
      ['title', 'platform'],
      ['Post B', 'tiktok'],
    ])
    XLSX.utils.book_append_sheet(workbook, sheetA, 'Alpha')
    XLSX.utils.book_append_sheet(workbook, sheetB, 'Beta')
    const buffer = XLSX.write(workbook, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer
    const file = new File([new Uint8Array(buffer)], 'posts.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    })

    const parsed = await parseImportFile(file)
    expect(parsed.sheets.map((sheet) => sheet.name)).toEqual(['Alpha', 'Beta'])
    expect(parsed.sheets[1].rows[0]?.title).toBe('Post B')
  })
})
