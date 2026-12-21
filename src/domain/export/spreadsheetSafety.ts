const FORMULA_TRIGGER = /^(?:[\t\r]|[\t\r ]*[=+\-@])/

export function isSpreadsheetFormulaInjection(value: string): boolean {
  return FORMULA_TRIGGER.test(value)
}

/** Prefix spreadsheet formula triggers so Excel/Sheets treat the cell as text. */
export function sanitizeSpreadsheetCell(value: string): string {
  if (!value || !isSpreadsheetFormulaInjection(value)) return value
  if (value.startsWith("'") && isSpreadsheetFormulaInjection(value.slice(1))) return value
  return `'${value}`
}

/** Restore values that this app prefixed during CSV/XLSX export. */
export function unsanitizeSpreadsheetCell(value: string): string {
  if (value.startsWith("'") && isSpreadsheetFormulaInjection(value.slice(1))) {
    return value.slice(1)
  }
  return value
}

export function sanitizeSpreadsheetRecord<T extends Record<string, string>>(row: T): T {
  const next = { ...row }
  for (const key of Object.keys(next) as Array<keyof T>) {
    next[key] = sanitizeSpreadsheetCell(String(next[key] ?? '')) as T[keyof T]
  }
  return next
}
