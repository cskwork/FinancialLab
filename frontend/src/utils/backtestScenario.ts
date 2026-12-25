/**
 * 백테스트 입력 조건
 * URL 쿼리(?symbol=SPY&interval=MONTHLY&dca=100&capital=400&start=&end=)와 상호 변환해
 * 새로고침·공유·투자 계획 화면의 링크가 같은 실행을 다시 만들 수 있게 한다.
 */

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
  return Math.min(MAX_BACKTEST_AMOUNT, dcaAmount * Math.max(1, purchaseDates(sessions, interval).length))
}

export type ScenarioField = 'dates' | 'capital' | 'dcaAmount'

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/

export function isValidAmount(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0.01 && value <= MAX_BACKTEST_AMOUNT
}

/** 잘못 입력된 항목. 비어 있으면 실행할 수 있다. */
export function invalidFields(scenario: Pick<BacktestScenario, 'capital' | 'dcaAmount' | 'startDate' | 'endDate'>): ScenarioField[] {
  const fields: ScenarioField[] = []
  if (!isIsoDay(scenario.startDate) || !isIsoDay(scenario.endDate) || scenario.startDate >= scenario.endDate) fields.push('dates')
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
