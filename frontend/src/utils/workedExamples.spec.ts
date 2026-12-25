import { describe, expect, it } from 'vitest'
import { workRisk, workSale, workSplitBuying } from './workedExamples'

const sale = { firstQty: 10, firstPrice: 100, secondQty: 10, secondPrice: 120, sellQty: 15, sellPrice: 130 }

describe('worked examples', () => {
  it('takes a sale from the oldest purchase first', () => {
    const worked = workSale(sale)!
    // 10 × $100 + 5 × $120 = $1,600, 매도 금액 15 × $130 = $1,950
    expect(worked.sale.matches.map(({ qty, unitCost }) => [qty, unitCost])).toEqual([[10, 100], [5, 120]])
    expect(worked.sale.costBasis).toBe(1600)
    expect(worked.sale.realizedPnL).toBe(350)
    expect(worked).toMatchObject({ sharesLeft: 5, averageCostLeft: 120 })
  })

  it('reports nothing left after selling every share', () => {
    expect(workSale({ ...sale, sellQty: 20 })).toMatchObject({ sharesLeft: 0, averageCostLeft: 0 })
  })

  it.each([{ sellQty: 21 }, { firstQty: 0 }, { firstPrice: -1 }, { sellPrice: Number.NaN }])('refuses a ledger that cannot happen: %o', (change) => {
    expect(workSale({ ...sale, ...change })).toBeNull()
  })

  it('refuses a cleared field, which a number input reports as an empty string', () => {
    expect(workSale({ ...sale, sellQty: '' as unknown as number })).toBeNull()
    expect(workRisk([100, '' as unknown as number])).toBeNull()
  })

  it('measures drawdown from the highest value so far', () => {
    const worked = workRisk([100, 110, 99, 104.5])!
    expect(worked.changes.map((change) => Number(change.toFixed(4)))).toEqual([10, -10, 5.5556])
    expect(worked.maxDrawdown).toBeCloseTo(10, 10)
  })

  it('annualizes with 252 sessions and a 2% risk-free rate', () => {
    const worked = workRisk([100, 101, 100])!
    expect(worked.volatility).toBeCloseTo(worked.stdDev * Math.sqrt(252), 10)
    expect(worked.sharpeRatio).toBeCloseTo(((worked.avgReturn - 2 / 252) / worked.stdDev) * Math.sqrt(252), 10)
  })

  it('gives both approaches the same money and buys once a month', () => {
    const worked = workSplitBuying([100, 80, 100], 100)!
    expect(worked.comparison.startingCapital).toBe(300)
    expect(worked.dcaStrategy.trades).toHaveLength(3)
    expect(worked.dcaStrategy.totalShares).toBeCloseTo(3.25, 10)
    expect(worked.lumpSumStrategy.totalShares).toBe(3)
    expect(worked.comparison.winner).toBe('DCA')
  })

  it('needs at least two positive prices', () => {
    expect(workSplitBuying([100], 100)).toBeNull()
    expect(workSplitBuying([100, 0], 100)).toBeNull()
  })
})
