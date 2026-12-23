import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { purchaseDates, runBacktest, type DcaInterval } from './backtest'

const months = (closes: number[]) =>
  closes.map((close, i) => ({ date: `2024-${String(i + 1).padStart(2, '0')}-02`, close }))

function compare(closes: number[], initialCapital: number, dcaAmount: number, dcaInterval: DcaInterval = 'MONTHLY') {
  return runBacktest({ candles: months(closes), initialCapital, dcaAmount, dcaInterval })
}

describe('runBacktest comparison', () => {
  it('does not call a strategy better only because more money went into it', () => {
    // A falling price: the lump sum has the larger share value but lost more of the same $1,000.
    const { dcaStrategy, lumpSumStrategy, comparison } = compare([100, 50], 1000, 100)
    expect(lumpSumStrategy.finalValue).toBeGreaterThan(dcaStrategy.finalValue)
    expect(dcaStrategy.endingValue).toBe(950) // 1 share + 2 shares at $50, $800 cash
    expect(lumpSumStrategy.endingValue).toBe(500)
    expect(comparison).toMatchObject({ winner: 'DCA', dcaDifference: 450 })
  })

  it('stops buying when the starting cash runs out and never spends more than it', () => {
    const { dcaStrategy } = compare([10, 10, 10, 10], 250, 100)
    expect(dcaStrategy.trades.map((trade) => trade.cost)).toEqual([100, 100, 50])
    expect(dcaStrategy).toMatchObject({ totalInvested: 250, cashLeft: 0, endingValue: 250 })
  })

  it('reports a tie when the first purchase already spends everything', () => {
    expect(compare([10, 13], 100, 5000).comparison).toMatchObject({ winner: 'TIE', dcaDifference: 0 })
    expect(compare([7, 7, 7], 100, 33.33).comparison.winner).toBe('TIE')
  })

  it('starts both curves at the starting cash and ends them at the ending values', () => {
    const { curve, dcaStrategy, lumpSumStrategy } = compare([100, 80, 120], 900, 300)
    expect(curve[0]).toMatchObject({ dcaValue: 900, lumpValue: 900 })
    expect(curve.at(-1)!.dcaValue).toBeCloseTo(dcaStrategy.endingValue, 8)
    expect(curve.at(-1)!.lumpValue).toBeCloseTo(lumpSumStrategy.endingValue, 8)
    expect(lumpSumStrategy.maxDrawdown).toBeCloseTo(20, 8)
    // Only $300 of $900 was exposed when the price fell 20 %.
    expect(dcaStrategy.maxDrawdown).toBeCloseTo((60 / 900) * 100, 8)
  })

  it('compares the bundled SPY sample on the same $400', () => {
    const candles = readFileSync('public/data/ohlcv/SPY.csv', 'utf8').trim().split('\n').slice(1)
      .map((line) => line.split(',')).map(([date, , , , close]) => ({ date: date!, close: Number(close) }))
    const { comparison } = runBacktest({ candles, initialCapital: 400, dcaAmount: 100, dcaInterval: 'MONTHLY' })
    expect(comparison.dcaEndingValue).toBeCloseTo(416.3068625664, 8)
    expect(comparison.lumpSumEndingValue).toBeCloseTo((400 / 476.24) * 510.16, 8)
    expect(comparison.winner).toBe('LUMP_SUM')
  })
})

describe('purchaseDates', () => {
  it('picks the first session of each month or ISO week', () => {
    const dates = ['2024-01-30', '2024-01-31', '2024-02-01', '2024-02-05', '2024-02-06']
    expect(purchaseDates(dates, 'MONTHLY')).toEqual(['2024-01-30', '2024-02-01'])
    expect(purchaseDates(dates, 'WEEKLY')).toEqual(['2024-01-30', '2024-02-05'])
    expect(purchaseDates([], 'WEEKLY')).toEqual([])
  })
})
