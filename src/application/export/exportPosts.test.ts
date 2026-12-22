import * as XLSX from 'xlsx'
import { describe, expect, it } from 'vitest'

import { exportPostsToCsv, exportPostsToXlsx } from '@/application/export/exportPosts'
import { autoMapColumns } from '@/application/import/mapColumns'
import { normalizeImportRows } from '@/application/import/validateImport'
import type { Post } from '@/domain/entities'
import { parseCsvText, parseImportFile } from '@/infrastructure/importers/parseTabular'

function post(partial: Partial<Post> & Pick<Post, 'id' | 'title'>): Post {
  return {
    workspaceId: 'ws',
    brandId: 'brand',
    platform: 'instagram',
    contentType: 'reel',
    status: 'draft',
    hashtags: [],
    assetIds: [],
    assetLinks: [],
    createdAt: '2026-12-21T00:00:00.000Z',
    updatedAt: '2026-12-21T00:00:00.000Z',
    ...partial,
  }
}

describe('post export formula protection', () => {
  it('prefixes formula-like CSV cells and restores them on re-import', () => {
    const csv = exportPostsToCsv(
      [
        post({
          id: 'p1',
          title: '=1+1',
          caption: '@SUM(A1)',
          notes: '-2+3',
        }),
      ],
      [],
      [],
      [],
    )

    expect(csv).toContain("'=1+1")
    expect(csv).toContain("'@SUM(A1)")
    expect(csv).toContain("'-2+3")
    expect(csv).not.toMatch(/(^|,)=1\+1/m)

    const workbook = parseCsvText(csv)
    const mapping = autoMapColumns(workbook.sheets[0]!.headers)
    const rows = normalizeImportRows(workbook.sheets[0]!.rows, mapping)
    expect(rows[0]?.title).toBe('=1+1')
    expect(rows[0]?.caption).toBe('@SUM(A1)')
    expect(rows[0]?.notes).toBe('-2+3')
  })

  it('writes XLSX formula-like cells as sanitized text', async () => {
    const buffer = exportPostsToXlsx(
      [post({ id: 'p1', title: '=HYPERLINK("https://evil.example")' })],
      [],
      [],
      [],
    )
    const workbook = XLSX.read(buffer, { type: 'array' })
    const sheet = workbook.Sheets.posts
    const titleCell = Object.values(sheet ?? {}).find(
      (cell) => typeof cell === 'object' && cell && 'v' in cell && String(cell.v).includes('HYPERLINK'),
    ) as XLSX.CellObject | undefined

    expect(titleCell?.t).toBe('s')
    expect(titleCell?.f).toBeUndefined()
    expect(String(titleCell?.v)).toBe('\'=HYPERLINK("https://evil.example")')

    const file = new File([new Uint8Array(buffer)], 'posts.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    })
    const parsed = await parseImportFile(file)
    const postsSheet = parsed.sheets.find((item) => item.name === 'posts')
    expect(postsSheet?.rows[0]?.title).toBe('=HYPERLINK("https://evil.example")')
  })
})
