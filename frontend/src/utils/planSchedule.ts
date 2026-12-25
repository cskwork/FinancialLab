/**
 * 정기 매수 계획의 일정과 월 환산 금액
 * 계획 날짜는 저장 형식(UTC 자정)의 날짜 부분만 의미가 있다. 시간대에 따라 하루씩 밀리지 않게 문자열로 다룬다.
 */

import Decimal from 'decimal.js'
import type { GoalResponse, PlanResponse } from '@/services/api/schemas'
import { goalPace } from './goalPace'

type Schedule = Pick<PlanResponse, 'interval' | 'startDate' | 'endDate' | 'isActive'>

/** 저장된 날짜·시각에서 날짜 부분(YYYY-MM-DD)만 */
export function storedDay(value: string): string {
  return new Date(value).toISOString().slice(0, 10)
}

/** 한 달에 드는 금액. 매주 계획은 1년 52주를 12개월로 나눈다. */
export function monthlyAmount(plan: Pick<PlanResponse, 'amountPerInterval' | 'interval'>): number {
  const amount = new Decimal(plan.amountPerInterval)
  return (plan.interval === 'WEEKLY' ? amount.times(52).dividedBy(12) : amount).toNumber()
}

/** 오늘 이후(오늘 포함) 첫 매수일. 멈췄거나 끝난 계획이면 null */
export function nextBuyDay(plan: Schedule, today: string): string | null {
  if (!plan.isActive) return null
  const start = storedDay(plan.startDate)
  const next = today <= start ? start : plan.interval === 'WEEKLY' ? nextWeekly(start, today) : nextMonthly(start, today)
  return plan.endDate && next > storedDay(plan.endDate) ? null : next
}

function nextWeekly(start: string, today: string): string {
  const DAY = 86_400_000
  const elapsed = (Date.parse(today) - Date.parse(start)) / DAY
  return new Date(Date.parse(start) + Math.ceil(elapsed / 7) * 7 * DAY).toISOString().slice(0, 10)
}

/** 시작일이 31일이면 짧은 달에는 그달 마지막 날에 산다 */
function nextMonthly(start: string, today: string): string {
  const dayOfMonth = Number(start.slice(8))
  let [year, month] = today.split('-').map(Number) as [number, number]
  const inMonth = () => {
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate()
    return `${year}-${String(month).padStart(2, '0')}-${String(Math.min(dayOfMonth, lastDay)).padStart(2, '0')}`
  }
  if (inMonth() >= today) return inMonth()
  month += 1
  if (month > 12) [year, month] = [year + 1, 1]
  return inMonth()
}

export interface MonthlyBudget {
  /** 진행 중인 목표들이 매월 필요로 하는 금액 (투자 수익 제외) */
  needed: number
  /** 진행 중인 계획들이 매월 투자하는 금액 */
  planned: number
  /** planned - needed */
  difference: number
}

/** 목표와 계획을 한 달 단위로 맞춰 비교한다. 이미 달성했거나 날짜가 지난 목표, 멈췄거나 끝난 계획은 빼고 센다. */
export function monthlyBudget(goals: GoalResponse[], plans: PlanResponse[], today: string): MonthlyBudget {
  const [year, month, day] = today.split('-').map(Number) as [number, number, number]
  const now = new Date(year, month - 1, day)
  const needed = goals.reduce((sum, goal) => {
    const pace = goalPace(goal.currentAmount, goal.targetAmount, new Date(goal.targetDate), now)
    return pace.status === 'saving' ? sum.plus(pace.perMonth) : sum
  }, new Decimal(0))
  const planned = plans
    .filter((plan) => nextBuyDay(plan, today) !== null)
    .reduce((sum, plan) => sum.plus(monthlyAmount(plan)), new Decimal(0))
  return { needed: needed.toNumber(), planned: planned.toNumber(), difference: planned.minus(needed).toNumber() }
}
