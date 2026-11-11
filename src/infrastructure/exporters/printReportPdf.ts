/**
 * Export a report via the browser print dialog (Save as PDF).
 * Keeps V1 free of model API keys and heavy PDF SDKs.
 */
export function printReportPdf(options?: { title?: string }): void {
  if (typeof window === 'undefined') {
    throw new Error('printReportPdf requires a browser window')
  }
  const previousTitle = document.title
  if (options?.title) {
    document.title = options.title
  }
  window.print()
  document.title = previousTitle
}
