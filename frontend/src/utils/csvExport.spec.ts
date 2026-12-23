import Papa from 'papaparse'
import { describe, expect, it } from 'vitest'
import type { TransactionResponse } from '@/services/api/schemas'
import { csvFileName, transactionsToCsv } from './csvExport'
import { parseCsvRows, type CsvTransactionRow } from './csvImport'

const rows: TransactionResponse[] = [
  { id: 2, portfolioId: 1, type: 'SELL', symbol: 'AAPL', qty: 0.123456, price: 201.2, fee: 1.5, timestamp: '2024-03-04T11:30:00.000Z', note: '=1+1' },
  { id: 1, portfolioId: 1, type: 'BUY', symbol: 'AAPL', qty: 50, price: 185.64, fee: 0, timestamp: '2024-01-02T14:30:00.000Z', note: '첫 매수, "메모"\n둘째 줄' },
  { id: 3, portfolioId: 1, type: 'WITHDRAW', fee: 0, timestamp: '2024-03-25T16:00:00.000Z' }
]

describe('transaction CSV export', () => {
  it('can be imported again without losing a value', () => {
    const csv = transactionsToCsv(rows)
    const parsed = Papa.parse<CsvTransactionRow>(csv, { header: true, skipEmptyLines: true })
    const { valid, invalid } = parseCsvRows(parsed.data)
    expect(invalid).toEqual([])
    const expected = [rows[1]!, rows[0]!, rows[2]!].map(({ type, symbol, qty, price, fee, timestamp, note }) => ({
      type, symbol, qty, price, fee, timestamp, note
    }))
    expect(valid).toEqual(expected)
  })

  it('keeps spreadsheet programs from running a note as a formula', () => {
    expect(transactionsToCsv(rows)).toContain(`"'=1+1"`)
  })

  it.each(["'=typed", "''-typed", "'plain", '-5%', '\tindented'])('returns the note %j exactly as typed', (note) => {
    const csv = transactionsToCsv([{ ...rows[0]!, note }])
    const parsed = Papa.parse<CsvTransactionRow>(csv, { header: true, skipEmptyLines: true })
    expect(parseCsvRows(parsed.data).valid[0]?.note).toBe(note)
  })

  it('names the file after the portfolio and stays safe for file systems', () => {
    expect(csvFileName('FinLab 샘플 포트폴리오 (2024)', '2024-04-01')).toBe('finlab-FinLab-샘플-포트폴리오-2024-2024-04-01.csv')
    expect(csvFileName('../../', '2024-04-01')).toBe('finlab-portfolio-2024-04-01.csv')
  })
})
