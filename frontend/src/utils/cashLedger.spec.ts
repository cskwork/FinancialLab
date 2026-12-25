import { describe, expect, it } from 'vitest'
import type { Transaction } from '@/services/db/schema'
import seed from '../../public/data/seeds/sample-transactions.json'
import { buildCashLedger, cashBalance, grossAmount, netAmount } from './cashLedger'

const tx = (id: number, type: Transaction['type'], qty?: number, price?: number, fee = 0, day = id): Transaction => ({
  id, portfolioId: 1, type, qty, price, fee, symbol: type === 'BUY' || type === 'SELL' ? 'SPY' : undefined,
  timestamp: new Date(Date.UTC(2024, 0, day))
})

describe('buildCashLedger', () => {
  it('charges fees on the side that pays them and carries the balance forward', () => {
    const ledger = buildCashLedger([
      tx(1, 'DEPOSIT', 1000, 1, 1),
      tx(2, 'BUY', 2, 100, 3),
      tx(3, 'SELL', 1, 150, 2),
      tx(4, 'WITHDRAW', 50, 1, 5)
    ])
    expect([...ledger.steps.values()]).toEqual([
      { change: 999, balance: 999 },
      { change: -203, balance: 796 },
      { change: 148, balance: 944 },
      { change: -55, balance: 889 }
    ])
    expect(ledger).toMatchObject({ deposited: 1000, withdrawn: 50, bought: 200, sold: 150, fees: 11, balance: 889, unrecorded: 0, firstShortfall: null })
  })

  it('replays by time, not by the order rows were entered', () => {
    const ledger = buildCashLedger([tx(2, 'BUY', 1, 100, 0, 5), tx(3, 'DEPOSIT', 100, 1, 0, 1)])
    expect(ledger.steps.get(2)).toEqual({ change: -100, balance: 0 })
    expect(ledger.firstShortfall).toBeNull()
  })

  it('leaves the balance unknown from a deposit without an amount instead of guessing', () => {
    const ledger = buildCashLedger([tx(1, 'DEPOSIT', 500, 1), tx(2, 'DEPOSIT'), tx(3, 'BUY', 1, 100)])
    expect(ledger.steps.get(1)?.balance).toBe(500)
    expect(ledger.steps.get(3)).toEqual({ change: -100, balance: null })
    expect(ledger).toMatchObject({ balance: null, unrecorded: 1, tracksCash: true })
  })

  it('does not report a shortfall for a ledger that never recorded cash', () => {
    const ledger = buildCashLedger([tx(1, 'BUY', 1, 100)])
    expect(ledger).toMatchObject({ tracksCash: false, balance: null, firstShortfall: null })
  })

  it('gives one balance to every screen: zero for an empty ledger, null when it cannot be known', () => {
    expect(cashBalance([])).toBe(0)
    expect(cashBalance([tx(1, 'BUY', 1, 100)])).toBeNull()
    expect(cashBalance([tx(1, 'DEPOSIT', 5000, 1), tx(2, 'BUY', 10, 400, 1.25), tx(3, 'SELL', 4, 420, 1)])).toBe(2677.75)
  })

  it('names the first trade that spent more than the cash on hand', () => {
    const ledger = buildCashLedger([tx(1, 'DEPOSIT', 50, 1), tx(2, 'BUY', 1, 100), tx(3, 'BUY', 1, 100)])
    expect(ledger.firstShortfall).toEqual({ id: 2, balance: -50 })
  })

  it('reads amounts written as a single number in an imported CSV', () => {
    expect(grossAmount(tx(1, 'DEPOSIT', 750))).toBe(750)
    expect(grossAmount(tx(1, 'DEPOSIT', undefined, 750))).toBe(750)
    expect(netAmount(tx(1, 'WITHDRAW', 750, 1, 2))).toBe(752)
  })

  it('keeps the bundled sample ledger in funds from the first trade to the last', () => {
    const rows = seed.transactions.map((row, i) => ({ ...row, id: i + 1, portfolioId: 1, timestamp: new Date(row.timestamp) }) as Transaction)
    const ledger = buildCashLedger(rows)
    expect(ledger.firstShortfall).toBeNull()
    expect(ledger.balance).toBeCloseTo(3975.4, 6)
    expect(ledger.deposited - ledger.withdrawn - ledger.bought + ledger.sold - ledger.fees).toBeCloseTo(ledger.balance!, 6)
  })
})
