import { todayIso } from './format'

export interface CsvColumn<T> {
  header: string
  value: (row: T) => string | number | null
}

/**
 * Text starting with =, +, - or @ is prefixed with an apostrophe, because spreadsheets would run it
 * as a formula and donor names and notes are free text.
 */
function cell(value: string | number | null): string {
  if (value === null) return ''
  if (typeof value === 'number') return String(value)
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe
}

export function toCsv<T>(rows: T[], columns: CsvColumn<T>[]): string {
  return [
    columns.map((column) => cell(column.header)).join(','),
    ...rows.map((row) => columns.map((column) => cell(column.value(row))).join(',')),
  ].join('\r\n')
}

export function downloadCsv<T>(name: string, rows: T[], columns: CsvColumn<T>[]) {
  // The byte order mark makes Excel read the file as UTF-8.
  const url = URL.createObjectURL(new Blob(['\uFEFF', toCsv(rows, columns)], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `warmmesh-${name}-${todayIso()}.csv`
  link.click()
  URL.revokeObjectURL(url)
}
