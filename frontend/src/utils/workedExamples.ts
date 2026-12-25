/**
 * 계산 방법 화면의 예제
 * 방문자가 바꾼 값을 앱이 실제로 쓰는 계산기에 그대로 넣는다. 설명과 앱의 답이 달라질 수 없다.
 */

import type { Transaction } from '@/services/db/schema'
import { runBacktest, type BacktestResult } from './backtest'
import { calculateHoldingsFromTransactions, FifoCalculator, type SaleRecord } from './fifoCalculator'
import { calculateMetrics, maxDrawdownOfValues, type MetricsResult } from './metrics'

export interface SaleInputs {
  firstQty: number
  firstPrice: number
  secondQty: number
  secondPrice: number
  sellQty: number
  sellPrice: number
}

export interface SaleExample {
  sale: SaleRecord
  sharesLeft: number
  /** 남은 주식의 평균 취득가. 모두 팔았으면 0 */
  averageCostLeft: number
}

const usable = (value: number) => Number.isFinite(value) && value > 0

/** 두 번 사고 한 번 파는 원장. 값이 비었거나 가진 것보다 많이 팔면 null */
export function workSale(inputs: SaleInputs): SaleExample | null {
  if (!Object.values(inputs).every(usable) || inputs.sellQty > inputs.firstQty + inputs.secondQty) return null

  const ledger = [
    trade(1, 'BUY', inputs.firstQty, inputs.firstPrice),
    trade(2, 'BUY', inputs.secondQty, inputs.secondPrice),
    trade(3, 'SELL', inputs.sellQty, inputs.sellPrice)
  ]
  const calculator = new FifoCalculator()
  calculator.processBuy(ledger)
  const left = calculateHoldingsFromTransactions(ledger).get('A')
  return {
    sale: calculator.getSaleRecords()[0]!,
    sharesLeft: left?.totalShares ?? 0,
    averageCostLeft: left?.avgCost ?? 0
  }
}

function trade(day: number, type: 'BUY' | 'SELL', qty: number, price: number): Transaction {
  return { id: day, portfolioId: 0, type, symbol: 'A', qty, price, fee: 0, timestamp: new Date(Date.UTC(2024, 0, day)) }
}

export interface RiskExample extends MetricsResult {
  /** 전날 대비 변화 (%) */
  changes: number[]
}

/** 매일의 평가액으로 위험 지표를 구한다. 양수가 아닌 값이 있으면 null */
export function workRisk(values: number[]): RiskExample | null {
  if (values.length < 2 || !values.every(usable)) return null
  const changes = values.slice(1).map((value, i) => (value / values[i]! - 1) * 100)
  return { ...calculateMetrics({ returns: changes }), maxDrawdown: maxDrawdownOfValues(values), changes }
}

/** 매월 한 번의 종가만 있는 시장에서 같은 돈을 나누어 살 때와 한 번에 살 때를 비교한다 */
export function workSplitBuying(prices: number[], monthlyAmount: number): BacktestResult | null {
  if (prices.length < 2 || !prices.every(usable) || !usable(monthlyAmount)) return null
  return runBacktest({
    initialCapital: monthlyAmount * prices.length,
    dcaAmount: monthlyAmount,
    dcaInterval: 'MONTHLY',
    candles: prices.map((close, month) => ({ date: new Date(Date.UTC(2024, month, 1)).toISOString().slice(0, 10), close }))
  })
}
