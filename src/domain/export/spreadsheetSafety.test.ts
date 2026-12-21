import { describe, expect, it } from 'vitest'

import {
  sanitizeSpreadsheetCell,
  unsanitizeSpreadsheetCell,
} from '@/domain/export/spreadsheetSafety'

describe('spreadsheet formula injection protection', () => {
  it('prefixes formula triggers and leaves ordinary text unchanged', () => {
    expect(sanitizeSpreadsheetCell('=1+1')).toBe("'=1+1")
    expect(sanitizeSpreadsheetCell('+SUM(A1)')).toBe("'+SUM(A1)")
    expect(sanitizeSpreadsheetCell('-Launch')).toBe("'-Launch")
    expect(sanitizeSpreadsheetCell('@cmd')).toBe("'@cmd")
    expect(sanitizeSpreadsheetCell('\t=1+1')).toBe("'\t=1+1")
    expect(sanitizeSpreadsheetCell('  =1+1')).toBe("'  =1+1")
    expect(sanitizeSpreadsheetCell('Launch Reel')).toBe('Launch Reel')
    expect(sanitizeSpreadsheetCell('11200')).toBe('11200')
    expect(sanitizeSpreadsheetCell('')).toBe('')
  })

  it('is idempotent and restores exported values', () => {
    const sanitized = sanitizeSpreadsheetCell('=HYPERLINK("https://evil.example")')
    expect(sanitizeSpreadsheetCell(sanitized)).toBe(sanitized)
    expect(unsanitizeSpreadsheetCell(sanitized)).toBe('=HYPERLINK("https://evil.example")')
    expect(unsanitizeSpreadsheetCell("'hello")).toBe("'hello")
  })
})
