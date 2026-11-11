import {
  IMPORT_FIELD_ALIASES,
  IMPORT_POST_FIELDS,
  type ImportPostField,
} from '@/domain/import/fields'

function normalizeHeader(header: string): string {
  return header.trim().toLowerCase().replace(/[\s_-]+/g, '')
}

export type ColumnMapping = Partial<Record<ImportPostField, string>>

export function autoMapColumns(headers: string[]): ColumnMapping {
  const mapping: ColumnMapping = {}
  const usedHeaders = new Set<string>()

  for (const field of IMPORT_POST_FIELDS) {
    const aliases = IMPORT_FIELD_ALIASES[field].map(normalizeHeader)
    const match = headers.find((header) => {
      if (usedHeaders.has(header)) return false
      return aliases.includes(normalizeHeader(header))
    })
    if (match) {
      mapping[field] = match
      usedHeaders.add(match)
    }
  }

  return mapping
}

export function applyMapping(
  row: Record<string, string>,
  mapping: ColumnMapping,
): Partial<Record<ImportPostField, string>> {
  const mapped: Partial<Record<ImportPostField, string>> = {}
  for (const field of IMPORT_POST_FIELDS) {
    const source = mapping[field]
    if (!source) continue
    mapped[field] = row[source] ?? ''
  }
  return mapped
}
