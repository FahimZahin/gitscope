export type ReportValue = string | number | boolean | null
export interface ReportColumn { label: string; weight?: number }
export interface AnalyticsReport {
  title: string
  slug: string
  exportedAt: string
  notes: string[]
  columns: ReportColumn[]
  rows: ReportValue[][]
}

function validateReport(report: AnalyticsReport) {
  if (!report.columns.length || report.columns.length > 12 || report.rows.length > 1000
    || report.rows.some((row) => row.length !== report.columns.length)
    || !Number.isFinite(Date.parse(report.exportedAt))) throw new Error('Invalid report data.')
}

function csvCell(value: ReportValue) {
  if (value === null) return '""'
  if (typeof value === 'number' && !Number.isFinite(value)) return '""'
  let text = String(value).replaceAll(String.fromCharCode(0), '')
  // Quote every field, and neutralize formula-like untrusted text before escaping.
  // Numeric data (including negative differences) remains numeric.
  if (typeof value === 'string' && /^(?:[\t\r\n]|\s*[=+\-@＝＋－＠])/u.test(text)) text = "'" + text
  return '"' + text.replace(/"/g, '""') + '"'
}

export function reportFilename(report: AnalyticsReport, extension: 'csv' | 'pdf') {
  const slug = report.slug.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 120) || 'report'
  return 'gitscope-' + slug + '-' + report.exportedAt.slice(0, 10) + '.' + extension
}

/** A rectangular, UTF-8 spreadsheet-friendly table with report context on each row. */
export function createCsv(report: AnalyticsReport): string {
  validateReport(report)
  const header = ['Report', 'Exported at (UTC)', 'Record count', 'Context', ...report.columns.map((column) => column.label)]
  const prefix = [report.title, report.exportedAt, report.rows.length, report.notes.join(' | ')]
  const rows = report.rows.length ? report.rows : [report.columns.map(() => null)]
  return '\uFEFF' + [header, ...rows.map((row) => [...prefix, ...row])]
    .map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n'
}

// Standard PDF Courier fonts support WinAnsi, not all Unicode. Keep printable
// Latin-1, transliterate common punctuation and explicitly replace other glyphs.
function display(value: ReportValue): string {
  if (value === null || (typeof value === 'number' && !Number.isFinite(value))) return 'N/A'
  return Array.from(String(value).normalize('NFC'), (character) => {
    const code = character.codePointAt(0)!
    return code < 32 || (code >= 127 && code <= 159) ? ' ' : character
  }).join('')
    .replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2013\u2014]/g, '-').replace(/\u2026/g, '...')
    .replace(/[^\x20-\x7e\xa0-\xff]/gu, '?')
}

function pdfLiteral(value: string): string {
  // Escape PDF string delimiters and encode extended bytes in octal so all
  // stream lengths and cross-reference offsets equal JS ASCII string lengths.
  return value.replace(/[\\()\x80-\xff]/g, (character) => {
    const code = character.charCodeAt(0)
    return code >= 128 ? '\\' + code.toString(8).padStart(3, '0') : '\\' + character
  })
}

function wrap(value: ReportValue, width: number, size: number): string[] {
  const limit = Math.max(1, Math.floor(width / (size * 0.6)))
  let rest = display(value).trim()
  const lines: string[] = []
  while (rest.length > limit) {
    const split = rest.lastIndexOf(' ', limit)
    const index = split > 0 ? split : limit
    lines.push(rest.slice(0, index))
    rest = rest.slice(index).trimStart()
  }
  lines.push(rest)
  return lines
}

/** Small vector-text PDF writer: fixed fonts, paginated tables, no network or scripts. */
export function createPdf(report: AnalyticsReport): Uint8Array<ArrayBuffer> {
  validateReport(report)
  const pageWidth = 842, pageHeight = 595, margin = 35, bottom = 42
  const tableWidth = pageWidth - margin * 2
  const weightSum = report.columns.reduce((sum, column) => sum + (column.weight ?? 1), 0)
  const widths = report.columns.map((column) => tableWidth * (column.weight ?? 1) / weightSum)
  const pages: string[] = []
  let commands: string[] = []
  let y = 0

  function text(value: string, x: number, baseline: number, size: number, bold = false, color = '0.12 0.16 0.24') {
    commands.push(`${color} rg BT /${bold ? 'F2' : 'F1'} ${size} Tf 1 0 0 1 ${x.toFixed(2)} ${baseline.toFixed(2)} Tm (${pdfLiteral(value)}) Tj ET`)
  }
  function rect(x: number, top: number, width: number, height: number, color: string) {
    commands.push(`${color} rg ${x.toFixed(2)} ${(top - height).toFixed(2)} ${width.toFixed(2)} ${height.toFixed(2)} re f`)
  }

  function rowLayout(values: ReportValue[], size: number) {
    const cells = values.map((value, index) => wrap(value, widths[index] - 12, size))
    return { cells, height: Math.max(...cells.map((cell) => cell.length)) * 12 + 9 }
  }

  function paintRow(layout: ReturnType<typeof rowLayout>, header: boolean, stripe: boolean) {
    if (header || stripe) rect(margin, y, tableWidth, layout.height, header ? '0.16 0.20 0.37' : '0.94 0.95 0.98')
    let x = margin
    layout.cells.forEach((cell, index) => {
      cell.forEach((line, lineIndex) => text(line, x + 6, y - 13 - lineIndex * 12, 9, header, header ? '1 1 1' : undefined))
      x += widths[index]
    })
    y -= layout.height
  }

  function startPage() {
    commands = []
    rect(0, pageHeight, pageWidth, 7, '0.31 0.27 0.90')
    text('GITSCOPE  /  DEVELOPER ANALYTICS', margin, 565, 10, true, '0.31 0.27 0.90')
    y = 540
    for (const line of wrap(report.title, tableWidth, 17)) { text(line, margin, y, 17, true); y -= 21 }
    text('Exported (UTC): ' + display(report.exportedAt) + '   |   Records: ' + report.rows.length, margin, y, 9)
    y -= 15
    for (const note of [...report.notes, 'N/A = unavailable. PDF uses Latin-1 text; other glyphs appear as ?. CSV preserves Unicode.']) {
      for (const line of wrap(note, tableWidth, 9)) { text(line, margin, y, 9); y -= 12 }
    }
    y -= 10
    paintRow(rowLayout(report.columns.map((column) => column.label), 9), true, false)
  }

  function finishPage() {
    commands.push('0.83 0.85 0.89 RG 0.6 w 35 34 m 807 34 l S')
    text('GitScope  |  Source: loaded GitHub analytics', margin, 20, 8, false, '0.35 0.38 0.47')
    text('Page ' + (pages.length + 1), pageWidth - margin - 60, 20, 8)
    pages.push(commands.join('\n') + '\n')
  }

  startPage()
  if (y < bottom + 20) throw new Error('Report headings are too large.')
  if (!report.rows.length) {
    text('No records in this report.', margin + 6, y - 15, 10)
  }
  report.rows.forEach((values, index) => {
    const row = rowLayout(values, 9)
    if (y - row.height < bottom) { finishPage(); startPage() }
    if (y - row.height < bottom) throw new Error('A report row is too long to fit on a page.')
    paintRow(row, false, index % 2 === 0)
  })
  finishPage()

  const objects: string[] = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, index) => (5 + index * 2) + ' 0 R').join(' ')}] >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold /Encoding /WinAnsiEncoding >>',
  ]
  for (const [index, stream] of pages.entries()) {
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + index * 2} 0 R >>`)
    objects.push(`<< /Length ${stream.length} >>\nstream\n${stream}endstream`)
  }
  let pdf = '%PDF-1.4\n'
  const offsets = [0]
  objects.forEach((object, index) => {
    offsets.push(pdf.length)
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`
  })
  const startXref = pdf.length
  pdf += `xref\n0 ${offsets.length}\n0000000000 65535 f \n`
  for (const offset of offsets.slice(1)) pdf += String(offset).padStart(10, '0') + ' 00000 n \n'
  pdf += `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${startXref}\n%%EOF\n`
  return new Uint8Array(new TextEncoder().encode(pdf))
}
