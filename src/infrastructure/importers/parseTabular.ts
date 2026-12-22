import Papa from 'papaparse'
import * as XLSX from 'xlsx'

import { unsanitizeSpreadsheetCell } from '@/domain/export/spreadsheetSafety'
import { MAX_IMPORT_BYTES, MAX_IMPORT_ROWS } from '@/domain/import/fields'

export interface ParsedSheet {
  name: string
  headers: string[]
  rows: Record<string, string>[]
}

export interface ParsedWorkbook {
  sheets: ParsedSheet[]
  activeSheetIndex: number
}

function assertSize(bytes: number) {
  if (bytes > MAX_IMPORT_BYTES) {
    throw new Error(`File exceeds ${MAX_IMPORT_BYTES / (1024 * 1024)} MB limit`)
  }
}

function sheetFromMatrix(name: string, matrix: string[][]): ParsedSheet {
  if (matrix.length === 0) {
    return { name, headers: [], rows: [] }
  }
  const headers = matrix[0].map((header, index) => header?.trim() || `column_${index + 1}`)
  const rows = matrix.slice(1).map((line) => {
    const record: Record<string, string> = {}
    headers.forEach((header, index) => {
      record[header] = unsanitizeSpreadsheetCell(line[index] ?? '')
    })
    return record
  })

  if (rows.length > MAX_IMPORT_ROWS) {
    throw new Error(`Row count exceeds ${MAX_IMPORT_ROWS} limit`)
  }

  return { name, headers, rows }
}

export function parseCsvText(text: string, fileName = 'csv'): ParsedWorkbook {
  const result = Papa.parse<string[]>(text, {
    header: false,
    skipEmptyLines: true,
  })
  if (result.errors.length > 0) {
    throw new Error(result.errors[0]?.message ?? 'CSV parse failed')
  }
  const matrix = (result.data ?? []).map((row) => row.map((cell) => String(cell ?? '')))
  return {
    sheets: [sheetFromMatrix(fileName, matrix)],
    activeSheetIndex: 0,
  }
}

export async function parseImportFile(file: File): Promise<ParsedWorkbook> {
  assertSize(file.size)
  const lower = file.name.toLowerCase()

  if (lower.endsWith('.csv') || file.type === 'text/csv') {
    const text = await file.text()
    return parseCsvText(text, file.name)
  }

  if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
    const buffer = await file.arrayBuffer()
    const workbook = XLSX.read(buffer, { type: 'array', cellDates: false })
    const sheets = workbook.SheetNames.map((name) => {
      const sheet = workbook.Sheets[name]
      const matrix = XLSX.utils.sheet_to_json<string[]>(sheet, {
        header: 1,
        raw: false,
        defval: '',
      }) as string[][]
      return sheetFromMatrix(name, matrix.map((row) => row.map((cell) => String(cell ?? ''))))
    })
    if (sheets.length === 0) {
      throw new Error('Workbook contains no sheets')
    }
    return { sheets, activeSheetIndex: 0 }
  }

  throw new Error('Unsupported file type. Use CSV or XLSX.')
}
