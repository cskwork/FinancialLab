import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createApp, type App } from 'vue'
import i18n from '@/i18n'
import type { TransactionResponse } from '@/services/api/schemas'
import { buildCashLedger } from '@/utils/cashLedger'
import TransactionLedger from './TransactionLedger.vue'
import source from './TransactionLedger.vue?raw'

let app: App | undefined

function mountRows(rows: TransactionResponse[]) {
  const cash = buildCashLedger(rows.map((row) => ({ ...row, timestamp: new Date(row.timestamp) })))
  const host = document.createElement('div')
  app = createApp(TransactionLedger, { transactions: rows, cash, busy: false })
  app.use(i18n).mount(host)
  return [...host.querySelectorAll('tbody tr')]
}

const text = (row: Element, selector: string) => row.querySelector(selector)!.textContent!.replace(/\s+/g, ' ').trim()
const row = (over: Partial<TransactionResponse>): TransactionResponse => ({
  id: 1, portfolioId: 1, type: 'SELL', symbol: 'AAPL', qty: 15, price: 201.2, fee: 1.5,
  timestamp: new Date(2024, 2, 4, 20, 30).toISOString(), ...over
})

describe('transaction ledger on a phone', () => {
  beforeEach(() => { i18n.global.locale.value = 'en' })
  afterEach(() => app?.unmount())

  // 좁은 화면에서는 수수료 열이 숨으므로 수량 칸이 합계의 차이를 설명해야 한다
  it('states the fee beside the shares and price, and on cash entries', () => {
    const [sell, deposit, free] = mountRows([
      row({}),
      row({ id: 2, type: 'DEPOSIT', symbol: undefined, qty: 500, price: 1, fee: 2 }),
      row({ id: 3, fee: 0 })
    ])
    expect(text(sell!, '.tx-qty')).toBe('15 × $201.20, fee $1.50')
    expect(text(sell!, '.tx-total')).toBe('$3,016.50')
    expect(text(deposit!, '.tx-qty')).toBe('fee $2.00')
    expect(text(free!, '.tx-qty')).toBe('15 × $201.20')
    expect(source).not.toMatch(/\.tx-qty\s*\{[^}]*display:\s*none/)
  })

  it('keeps the time of day, so trades on one day can be told apart', () => {
    const [first] = mountRows([row({})])
    expect(text(first!, '.tx-date .phone-only')).toMatch(/3\/4\/2024.*8:30/)
  })
})
