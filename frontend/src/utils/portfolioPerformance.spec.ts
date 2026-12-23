import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import sample from '../../public/data/seeds/sample-transactions.json'
import type { Transaction } from '@/services/db/schema'
import { buildPerformance, matchesHoldings } from './portfolioPerformance'

let nextId = 1
function tx(type: Transaction['type'], symbol: string | undefined, qty: number, price: number, at: string, fee = 0): Transaction {
  return { id: nextId++, portfolioId: 1, type, symbol, qty, price, fee, timestamp: new Date(at) }
}

const closes = (rows: Array<[string, number]>) => rows.map(([date, close]) => ({ date, close }))

function csvCloses(symbol: string) {
  return readFileSync(`public/data/ohlcv/${symbol}.csv`, 'utf8').trim().split('\n').slice(1)
    .map((line) => line.split(',')).map(([date, , , , close]) => ({ date: date!, close: Number(close) }))
}

describe('buildPerformance', () => {
  it('adds up to the dashboard figures for the bundled sample ledger', () => {
    const ledger = sample.transactions.map((row, i): Transaction => ({
      ...row, id: i + 1, type: row.type as Transaction['type'], portfolioId: 1, timestamp: new Date(row.timestamp)
    }))
    const report = buildPerformance(ledger, new Map([['AAPL', csvCloses('AAPL')], ['SPY', csvCloses('SPY')]]))!

    expect(report.marketValue).toBeCloseTo(31930.3, 6)
    expect(report.unrealizedPnL).toBeCloseTo(2361, 6)
    expect(report.realizedPnL).toBeCloseTo(544.7, 6)
    expect(report.totalPnL).toBeCloseTo(2905.7, 6)
    expect(report.points[0]!.date).toBe('2024-01-02')
    expect(report.points.at(-1)).toMatchObject({ date: '2024-04-01', marketValue: report.marketValue })
    expect(report.points.filter((point) => point.sold).map((point) => point.date)).toEqual(['2024-03-04', '2024-03-21'])
    expect(report.sales.map((sale) => sale.symbol)).toEqual(['SPY', 'AAPL'])
  })

  it('shows which lots a sale used, oldest first, with their fees', () => {
    const report = buildPerformance(
      [
        tx('BUY', 'T', 10, 100, '2024-01-01T15:00:00Z', 10),
        tx('BUY', 'T', 5, 120, '2024-01-02T15:00:00Z', 5),
        tx('SELL', 'T', 12, 150, '2024-01-03T15:00:00Z', 6)
      ],
      new Map([['T', closes([['2024-01-03', 150]])]])
    )!
    expect(report.sales[0]).toMatchObject({
      realizedPnL: 542,
      matches: [{ qty: 10, unitCost: 101 }, { qty: 2, unitCost: 121 }]
    })
    expect(report.unrealizedPnL).toBe(87)
  })

  it('values a trade on a day without a price at the latest close before it', () => {
    const report = buildPerformance(
      [tx('BUY', 'T', 1, 10, '2024-01-02T15:00:00Z'), tx('BUY', 'T', 1, 30, '2026-06-01T15:00:00Z')],
      new Map([['T', closes([['2024-01-02', 10], ['2024-01-03', 12]])]])
    )!
    expect(report.points.map((point) => [point.date, point.marketValue])).toEqual([
      ['2024-01-02', 10], ['2024-01-03', 12], ['2026-06-01', 24]
    ])
  })

  it('values symbols without any sample price at cost and says so', () => {
    const report = buildPerformance([tx('BUY', 'ZZZ', 2, 50, '2024-01-02T15:00:00Z', 1)], new Map())!
    expect(report).toMatchObject({ marketValue: 101, unrealizedPnL: 0 })
    expect(report.lastCloses.has('ZZZ')).toBe(false)
  })

  it('keeps realized profit after everything is sold', () => {
    const report = buildPerformance(
      [tx('BUY', 'T', 1, 10, '2024-01-02T15:00:00Z'), tx('SELL', 'T', 1, 14, '2024-01-03T15:00:00Z')],
      new Map([['T', closes([['2024-01-02', 10], ['2024-01-03', 14], ['2024-01-04', 99]])]])
    )!
    expect(report).toMatchObject({ marketValue: 0, costBasis: 0, realizedPnL: 4, totalPnL: 4, returnOnPurchases: 40 })
  })

  it('returns nothing to plot for deposits only', () => {
    expect(buildPerformance([tx('DEPOSIT', undefined, 0, 0, '2024-01-02T15:00:00Z')], new Map())).toBeNull()
  })
})

describe('ledger order and reconciliation', () => {
  it('applies same-minute trades in the order they were recorded, whatever order they arrive in', () => {
    const buy = tx('BUY', 'T', 1, 10, '2024-01-02T15:00:00Z')
    const sell = tx('SELL', 'T', 1, 11, '2024-01-02T15:00:00Z')
    expect(buildPerformance([sell, buy], new Map())!.realizedPnL).toBe(1)
  })

  it('detects a transaction list that does not add up to the holdings', () => {
    const buy = tx('BUY', 'T', 3, 10, '2024-01-02T15:00:00Z')
    expect(matchesHoldings([buy], [{ symbol: 'T', shares: 3 }])).toBe(true)
    expect(matchesHoldings([buy], [{ symbol: 'T', shares: 8 }])).toBe(false)
    expect(matchesHoldings([buy], [])).toBe(false)
  })
})
