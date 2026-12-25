import { describe, expect, it } from 'vitest'
import { closeOnOrBefore, defaultTradeTime, draftFromTransaction, draftTotal, emptyDraft, sharesHeldAt, toTransactionRequest, type TransactionDraft } from './transactionDraft'

const draft = (over: Partial<TransactionDraft>): TransactionDraft => ({ ...emptyDraft(new Date(2024, 0, 2, 9, 30)), ...over })

describe('transaction draft', () => {
  it('drops the symbol, quantity and price left over from a trade when the entry becomes a deposit', () => {
    const request = toTransactionRequest(draft({ type: 'DEPOSIT', symbol: 'AAPL', qty: 3, price: 10, amount: 500 }), 7)
    expect(request).toMatchObject({ portfolioId: 7, type: 'DEPOSIT', symbol: undefined, qty: 500, price: 1, fee: 0 })
  })

  it('treats cleared number fields as missing, not as an empty string', () => {
    const request = toTransactionRequest(draft({ symbol: ' aapl ', qty: '', price: 10, fee: '' }), 1)
    expect(request).toMatchObject({ symbol: 'aapl', qty: undefined, price: 10, fee: 0 })
    expect(draftTotal(draft({ qty: '', price: 10 }))).toBeNull()
  })

  it('totals a sale after its fee and a withdrawal with its fee', () => {
    expect(draftTotal(draft({ type: 'SELL', qty: 2, price: 100, fee: 3 }))).toBe(197)
    expect(draftTotal(draft({ type: 'WITHDRAW', amount: 100, fee: 3 }))).toBe(103)
  })

  it('copies a stored row back into the form', () => {
    const timestamp = new Date(2024, 1, 1, 9, 0).toISOString()
    const copied = draftFromTransaction({ id: 1, portfolioId: 1, type: 'DEPOSIT', qty: 200, price: 1, fee: 0, timestamp })
    expect(copied).toMatchObject({ type: 'DEPOSIT', amount: 200, qty: undefined, timestamp: '2024-02-01T09:00' })
    expect(toTransactionRequest(copied, 1).timestamp).toBe(timestamp)
  })

  it('rounds a copied cash amount to the cents the form accepts', () => {
    const imported = { id: 1, portfolioId: 1, type: 'DEPOSIT' as const, qty: 3, price: 33.333, fee: 0, timestamp: '2024-02-01T00:00:00Z' }
    expect(draftFromTransaction(imported).amount).toBe(100)
    expect(draftFromTransaction({ ...imported, qty: undefined, price: undefined }).amount).toBeUndefined()
  })

  it('rounds a copied trade to the decimals the quantity, price and fee fields accept', () => {
    const imported = { id: 1, portfolioId: 1, type: 'BUY' as const, symbol: 'AAPL', qty: 0.123456789, price: 150.12345, fee: 0.005, timestamp: '2024-02-01T00:00:00Z' }
    expect(draftFromTransaction(imported)).toMatchObject({ qty: 0.12345679, price: 150.1235, fee: 0.01, amount: undefined })
  })

  it('counts the shares held at the time of the sale, not today', () => {
    const row = (type: 'BUY' | 'SELL', qty: number, day: number, symbol = 'SPY') =>
      ({ portfolioId: 1, type, qty, symbol, price: 1, fee: 0, timestamp: new Date(2024, 0, day) })
    const rows = [row('BUY', 0.1, 1), row('BUY', 0.2, 2), row('SELL', 0.1, 3), row('BUY', 5, 4), row('BUY', 9, 1, 'AAPL')]
    expect(sharesHeldAt(rows, 'SPY', new Date(2024, 0, 2))).toBe(0.3)
    expect(sharesHeldAt(rows, 'SPY', new Date(2024, 0, 3))).toBe(0.2)
  })

  it('offers the last close on or before the entry date', () => {
    const candle = (date: string, close: number) => ({ symbol: 'SPY', date, open: 1, high: 1, low: 1, close, volume: 1 })
    const candles = [candle('2024-01-05', 10), candle('2024-01-08', 11)]
    expect(closeOnOrBefore(candles, '2024-01-07')?.close).toBe(10)
    expect(closeOnOrBefore(candles, '2024-01-04')).toBeUndefined()
  })
})

describe('defaultTradeTime', () => {
  const now = new Date(2026, 11, 25, 10, 0)
  const at = (timestamp: Date) => ({ portfolioId: 1, type: 'DEPOSIT' as const, qty: 1, price: 1, fee: 0, timestamp })

  it('starts a practice trade on the last day that has a price', () => {
    expect(defaultTradeTime('2024-04-01', [], now).toDateString()).toBe(new Date(2024, 3, 1).toDateString())
  })

  it('never puts a new entry before the newest one, and never in the future', () => {
    const later = new Date(2024, 5, 3, 14, 0)
    expect(defaultTradeTime('2024-04-01', [at(later)], now).getTime()).toBeGreaterThanOrEqual(later.getTime())
    expect(defaultTradeTime(undefined, [], now)).toEqual(now)
  })
})
