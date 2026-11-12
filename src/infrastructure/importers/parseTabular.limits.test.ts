import { describe, expect, it } from 'vitest'

import { MAX_IMPORT_BYTES, MAX_IMPORT_ROWS } from '@/domain/import/fields'
import { parseCsvText, parseImportFile } from '@/infrastructure/importers/parseTabular'

describe('parseTabular limits', () => {
  it('rejects CSV row counts above MAX_IMPORT_ROWS', () => {
    const header = 'title,platform'
    const lines = Array.from({ length: MAX_IMPORT_ROWS + 1 }, (_, index) => `Post ${index},instagram`)
    const csv = [header, ...lines].join('\n')
    expect(() => parseCsvText(csv)).toThrow(/Row count exceeds/)
  })

  it('rejects files larger than MAX_IMPORT_BYTES', async () => {
    const oversized = new File([new Uint8Array(MAX_IMPORT_BYTES + 1)], 'huge.csv', {
      type: 'text/csv',
    })
    await expect(parseImportFile(oversized)).rejects.toThrow(/MB limit/)
  })
})
