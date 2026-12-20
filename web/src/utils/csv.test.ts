import { describe, expect, it } from 'vitest'
import { toCsv } from './csv'

describe('toCsv', () => {
  const columns = [
    { header: 'Text', value: (row: { text: string | null; n: number }) => row.text },
    { header: 'Number', value: (row: { text: string | null; n: number }) => row.n },
  ]

  it('quotes separators, quotes and line breaks', () => {
    expect(toCsv([{ text: 'a, "b"\nc', n: 1 }], columns)).toBe('Text,Number\r\n"a, ""b""\nc",1')
  })

  it('disarms spreadsheet formulas but keeps negative numbers', () => {
    expect(toCsv([{ text: '=HYPERLINK("x")', n: -5 }], columns)).toBe('Text,Number\r\n"\'=HYPERLINK(""x"")",-5')
  })

  it('leaves missing values empty', () => {
    expect(toCsv([{ text: null, n: 0 }], columns)).toBe('Text,Number\r\n,0')
  })
})
