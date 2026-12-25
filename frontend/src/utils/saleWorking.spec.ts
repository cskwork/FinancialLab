import { describe, expect, it } from 'vitest'
import type { Transaction } from '@/services/db/schema'
import { FifoCalculator } from './fifoCalculator'
import { formatUnitCost } from './localeFormat'
import { saleWorking } from './saleWorking'

const tx = (id: number, type: 'BUY' | 'SELL', qty: number, price: number, fee: number): Transaction => ({
  id, portfolioId: 1, type, symbol: 'SPY', qty, price, fee, timestamp: new Date(Date.UTC(2024, 0, id))
})

function workingOf(...ledger: Transaction[]) {
  const calculator = new FifoCalculator()
  calculator.processBuy(ledger)
  return saleWorking(calculator.getSaleRecords().at(-1)!)
}

describe('saleWorking', () => {
  it('shows figures a reader can multiply and subtract to reach the profit', () => {
    // 데모의 SPY 매도: 5,076.70 − 10 × 476.315 = 313.55 (단가를 476.32로 적으면 313.50이 된다)
    const { proceeds, lots, realizedPnL } = workingOf(tx(1, 'BUY', 20, 476.24, 1.5), tx(2, 'SELL', 10, 507.77, 1))
    expect({ proceeds, realizedPnL }).toEqual({ proceeds: 5076.7, realizedPnL: 313.55 })
    expect(formatUnitCost(lots[0]!.unitCost, 'en')).toBe('$476.315')
    expect(lots[0]!.cost).toBe(4763.15)
  })

  it('makes rounded lots add up to the cent', () => {
    const { proceeds, lots, realizedPnL } = workingOf(
      tx(1, 'BUY', 3, 10, 0.01), tx(2, 'BUY', 3, 10, 0.01), tx(3, 'BUY', 3, 10, 0.01), tx(4, 'SELL', 4.5, 11, 0)
    )
    const cost = lots.reduce((sum, lot) => sum + Math.round(lot.cost * 100), 0)
    expect(Math.round(proceeds * 100) - cost).toBe(Math.round(realizedPnL * 100))
  })
})
