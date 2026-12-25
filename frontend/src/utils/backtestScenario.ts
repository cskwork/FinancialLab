/**
 * 백테스트 입력 조건
 * URL 쿼리(?symbol=SPY&interval=MONTHLY&dca=100&capital=400&start=&end=)와 상호 변환해
 * 새로고침·공유·투자 계획 화면의 링크가 같은 실행을 다시 만들 수 있게 한다.
 */

import Decimal from 'decimal.js'
import { MAX_BACKTEST_AMOUNT, purchaseDates, type DcaInterval } from './backtest'

/** 비교에 필요한 최소 거래일 수 */
export const MIN_SESSIONS = 10

export interface BacktestScenario {
  symbol: string
  interval: DcaInterval
  dcaAmount: number
  capital: number
  startDate: string
  endDate: string
}

/** 시작 자금과 기간은 비워 둘 수 있다: 시세 전체 기간과 그 기간의 모든 회차 금액으로 채운다 */
export type ScenarioInput = Pick<BacktestScenario, 'symbol' | 'interval' | 'dcaAmount'> & Partial<BacktestScenario>

export const EXAMPLE_SCENARIOS = [
  { key: 'preset1', symbol: 'SPY', interval: 'MONTHLY', dcaAmount: 100 },
  { key: 'preset2', symbol: 'AAPL', interval: 'WEEKLY', dcaAmount: 50 },
  { key: 'preset3', symbol: 'QQQ', interval: 'MONTHLY', dcaAmount: 150 }
] as const satisfies ReadonlyArray<ScenarioInput & { key: string }>

/** 기간 안의 모든 회차를 살 수 있는 시작 자금. 거래일이 없으면 한 회차 금액이다. */
export function capitalForEveryPurchase(sessions: string[], interval: DcaInterval, dcaAmount: number): number {
  return Math.min(MAX_BACKTEST_AMOUNT, new Decimal(dcaAmount).times(Math.max(1, purchaseDates(sessions, interval).length)).toNumber())
}

export interface PriceRange {
  start: string
  end: string
}

/**
 * 요청한 기간에서 시세가 있는 부분만 남긴다. 링크에 더 긴 기간이 적혀 있어도 그 기간을 모두 계산한 것처럼 보이지 않게,
 * 줄였는지를 함께 돌려준다. 겹치는 날이 없으면 그대로 두어 기간 오류로 안내한다.
 */
export function clampPeriod(startDate: string, endDate: string, range: PriceRange): { startDate: string; endDate: string; shortened: boolean } {
  if (startDate > range.end || endDate < range.start) return { startDate, endDate, shortened: false }
  const start = startDate < range.start ? range.start : startDate
  const end = endDate > range.end ? range.end : endDate
  return { startDate: start, endDate: end, shortened: start !== startDate || end !== endDate }
}

/** 기간의 길이를 사람이 말하는 단위로: 두 달이 안 되면 일, 그보다 길면 어림한 개월 */
export function periodLength(start: string, end: string): { unit: 'days' | 'months'; count: number } {
  const days = Math.round((Date.parse(end) - Date.parse(start)) / 86_400_000)
  return days < 60 ? { unit: 'days', count: days + 1 } : { unit: 'months', count: Math.round(days / 30.44) }
}

/** range: 시세가 없는 날짜가 들어 있는 기간 */
export type ScenarioField = 'dates' | 'range' | 'capital' | 'dcaAmount'

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/

export function isValidAmount(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0.01 && value <= MAX_BACKTEST_AMOUNT
}

/** 잘못 입력된 항목. 비어 있으면 실행할 수 있다. */
export function invalidFields(
  scenario: Pick<BacktestScenario, 'capital' | 'dcaAmount' | 'startDate' | 'endDate'>,
  range: PriceRange | null = null
): ScenarioField[] {
  const fields: ScenarioField[] = []
  if (!isIsoDay(scenario.startDate) || !isIsoDay(scenario.endDate) || scenario.startDate >= scenario.endDate) fields.push('dates')
  else if (range && (scenario.startDate < range.start || scenario.endDate > range.end)) fields.push('range')
  if (!isValidAmount(scenario.capital)) fields.push('capital')
  if (!isValidAmount(scenario.dcaAmount)) fields.push('dcaAmount')
  return fields
}

export function scenarioToQuery(scenario: BacktestScenario): Record<string, string> {
  return {
    symbol: scenario.symbol,
    interval: scenario.interval,
    dca: String(scenario.dcaAmount),
    capital: String(scenario.capital),
    start: scenario.startDate,
    end: scenario.endDate
  }
}

/** 백테스트 링크로 들어왔는지. 읽을 수 없는 링크를 조용히 무시하지 않고 알리는 데 쓴다. */
export function hasScenarioQuery(query: Record<string, unknown>): boolean {
  return ['symbol', 'interval', 'dca'].some((key) => key in query)
}

/** 쿼리에서 읽을 수 있는 값만 돌려준다. 심볼·주기·금액이 없거나 잘못되면 null. */
export function scenarioFromQuery(
  query: Record<string, unknown>
): (Pick<BacktestScenario, 'symbol' | 'interval' | 'dcaAmount'> & Partial<BacktestScenario>) | null {
  const symbol = typeof query.symbol === 'string' ? query.symbol.trim().toUpperCase() : ''
  const interval = query.interval
  const dcaAmount = numberFrom(query.dca)
  if (!symbol || (interval !== 'WEEKLY' && interval !== 'MONTHLY') || dcaAmount === undefined) return null

  return {
    symbol,
    interval,
    dcaAmount,
    capital: numberFrom(query.capital),
    startDate: isIsoDay(query.start) ? query.start : undefined,
    endDate: isIsoDay(query.end) ? query.end : undefined
  }
}

function numberFrom(value: unknown): number | undefined {
  if (typeof value !== 'string' || value.trim() === '') return undefined
  const parsed = Number(value)
  return isValidAmount(parsed) ? parsed : undefined
}

function isIsoDay(value: unknown): value is string {
  return typeof value === 'string' && ISO_DAY.test(value) && !Number.isNaN(Date.parse(value))
}
