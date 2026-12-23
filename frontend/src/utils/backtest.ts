/**
 * 적립식(DCA) 대 일시 매수 비교 규칙
 *
 * 두 전략은 같은 시작 자금으로 출발한다. 일시 매수는 첫 거래일에 전부 투자하고,
 * 적립식은 주기마다 정해진 금액을 매수하면서 남은 돈을 현금(이자 0%)으로 보유한다.
 * 승자는 같은 자금의 최종 평가액(주식 + 현금)으로 정한다.
 */

import Decimal from 'decimal.js'
import { buildEquityCurves, type EquityPoint, type PricePoint } from './equityCurve'
import { maxDrawdownOfValues } from './metrics'

export type DcaInterval = 'WEEKLY' | 'MONTHLY'
export type BacktestWinner = 'DCA' | 'LUMP_SUM' | 'TIE'

/** 화면 입력과 계산이 함께 쓰는 한 번에 다룰 수 있는 최대 금액 (USD) */
export const MAX_BACKTEST_AMOUNT = 1_000_000_000

export interface BacktestParams {
  initialCapital: number
  dcaAmount: number
  dcaInterval: DcaInterval
  candles: PricePoint[]
}

export interface TradeRecord {
  date: string
  shares: number
  price: number
  cost: number
}

export interface StrategyResult {
  totalInvested: number
  totalShares: number
  avgCost: number
  /** 보유 주식의 최종 평가액 (현금 제외) */
  finalValue: number
  totalReturn: number
  returnPercentage: number
  /** 기간이 끝날 때까지 투자하지 않은 현금 */
  cashLeft: number
  /** 주식 + 남은 현금 */
  endingValue: number
  /** 시작 자금 대비 수익률 (%) */
  budgetReturnPercentage: number
  /** 일별 평가액(주식 + 현금)의 고점 대비 최대 하락률 (%) */
  maxDrawdown: number
  trades: TradeRecord[]
}

export interface BacktestResult {
  dcaStrategy: StrategyResult
  lumpSumStrategy: StrategyResult
  comparison: {
    startingCapital: number
    dcaEndingValue: number
    lumpSumEndingValue: number
    dcaDifference: number
    winner: BacktestWinner
  }
  curve: EquityPoint[]
}

/** ISO 주는 월요일에 시작한다. 그 월요일 날짜는 해가 바뀌어도 유일한 키다. */
function calendarPeriod(date: string, interval: DcaInterval): string {
  if (interval === 'MONTHLY') return date.slice(0, 7)
  const day = new Date(`${date}T00:00:00Z`)
  day.setUTCDate(day.getUTCDate() - (day.getUTCDay() + 6) % 7)
  return day.toISOString().slice(0, 10)
}

/** 날짜순 거래일에서 각 주·월의 첫 거래일만 고른다 */
export function purchaseDates(sortedDates: string[], interval: DcaInterval): string[] {
  return sortedDates.filter(
    (date, i) => i === 0 || calendarPeriod(date, interval) !== calendarPeriod(sortedDates[i - 1]!, interval)
  )
}

export function runBacktest(params: BacktestParams): BacktestResult {
  // Dates define the schedule; sort a copy so the caller's rows stay unchanged.
  const candles = params.candles.toSorted((a, b) => a.date.localeCompare(b.date))
  const first = candles[0]
  const last = candles.at(-1)
  if (!first || !last) throw new Error('No candles available')

  const capital = new Decimal(params.initialCapital)
  const buyDates = new Set(purchaseDates(candles.map((candle) => candle.date), params.dcaInterval))

  const dcaTrades: TradeRecord[] = []
  let cash = capital
  for (const candle of candles) {
    if (!buyDates.has(candle.date) || cash.lte(0)) continue
    // 남은 현금이 회차 금액보다 적으면 남은 만큼만 매수한다
    const cost = Decimal.min(params.dcaAmount, cash)
    dcaTrades.push(buyAt(candle, cost))
    cash = cash.minus(cost)
  }
  const lumpTrades = [buyAt(first, capital)]

  const curve = buildEquityCurves(candles, dcaTrades, lumpTrades, params.initialCapital)
  const dcaStrategy = summarize(dcaTrades, last.close, capital, curve.map((point) => point.dcaValue))
  const lumpSumStrategy = summarize(lumpTrades, last.close, capital, curve.map((point) => point.lumpValue))
  const difference = new Decimal(dcaStrategy.endingValue).minus(lumpSumStrategy.endingValue)

  return {
    dcaStrategy,
    lumpSumStrategy,
    comparison: {
      startingCapital: params.initialCapital,
      dcaEndingValue: dcaStrategy.endingValue,
      lumpSumEndingValue: lumpSumStrategy.endingValue,
      dcaDifference: difference.toNumber(),
      winner: pickWinner(difference)
    },
    curve
  }
}

/** 표시 단위(센트)에서 차이가 없으면 무승부로 본다 */
function pickWinner(difference: Decimal): BacktestWinner {
  if (difference.abs().lt(0.005)) return 'TIE'
  return difference.gt(0) ? 'DCA' : 'LUMP_SUM'
}

function buyAt(candle: PricePoint, cost: Decimal): TradeRecord {
  return {
    date: candle.date,
    shares: cost.dividedBy(candle.close).toNumber(),
    price: candle.close,
    cost: cost.toNumber()
  }
}

function summarize(trades: TradeRecord[], lastClose: number, capital: Decimal, dailyValues: number[]): StrategyResult {
  const invested = trades.reduce((sum, trade) => sum.plus(trade.cost), new Decimal(0))
  const shares = trades.reduce((sum, trade) => sum.plus(trade.shares), new Decimal(0))
  const finalValue = shares.times(lastClose)
  const totalReturn = finalValue.minus(invested)
  const cashLeft = capital.minus(invested)
  const endingValue = finalValue.plus(cashLeft)

  return {
    totalInvested: invested.toNumber(),
    totalShares: shares.toNumber(),
    avgCost: invested.dividedBy(shares).toNumber(),
    finalValue: finalValue.toNumber(),
    totalReturn: totalReturn.toNumber(),
    returnPercentage: totalReturn.dividedBy(invested).times(100).toNumber(),
    cashLeft: cashLeft.toNumber(),
    endingValue: endingValue.toNumber(),
    budgetReturnPercentage: endingValue.minus(capital).dividedBy(capital).times(100).toNumber(),
    maxDrawdown: maxDrawdownOfValues(dailyValues),
    trades
  }
}
