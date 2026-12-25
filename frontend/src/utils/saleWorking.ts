/**
 * 매도 손익 풀이
 * 화면에 적힌 센트 단위 숫자끼리 더하고 빼도 손익과 맞아야 한다: 매도 대금 − 매수분 원가의 합 = 손익.
 * 매수분을 하나씩 반올림하면 합이 1센트 어긋날 수 있으므로 남는 차이는 마지막 매수분에 넣는다.
 */

import Decimal from 'decimal.js'
import type { SaleRecord } from './fifoCalculator'

const cents = (value: Decimal.Value) => new Decimal(value).toDecimalPlaces(2)

export interface SaleWorking {
  proceeds: number
  lots: Array<{ purchaseDate: Date; qty: number; unitCost: number; cost: number }>
  realizedPnL: number
}

export function saleWorking(sale: SaleRecord): SaleWorking {
  const proceeds = cents(sale.proceeds)
  const realizedPnL = cents(sale.realizedPnL)
  let left = proceeds.minus(realizedPnL)
  const lots = sale.matches.map(({ purchaseDate, qty, unitCost }, i) => {
    const cost = i === sale.matches.length - 1 ? left : cents(new Decimal(qty).times(unitCost))
    left = left.minus(cost)
    return { purchaseDate, qty, unitCost, cost: cost.toNumber() }
  })
  return { proceeds: proceeds.toNumber(), lots, realizedPnL: realizedPnL.toNumber() }
}
