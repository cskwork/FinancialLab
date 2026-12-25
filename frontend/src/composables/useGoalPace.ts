/** 목표의 월 필요 금액을 현재 언어의 문장으로 바꾼다 */

import { useI18n } from 'vue-i18n'
import type { GoalResponse } from '@/services/api/schemas'
import { goalPace } from '@/utils/goalPace'
import { formatWon } from '@/utils/exampleRate'
import { formatNumber, formatUsd } from '@/utils/localeFormat'

type PacedGoal = Pick<GoalResponse, 'currentAmount' | 'targetAmount' | 'targetDate'>

export function useGoalPace() {
  const { t, locale } = useI18n()

  const paceOf = (goal: PacedGoal) => goalPace(goal.currentAmount, goal.targetAmount, new Date(goal.targetDate))

  /** 한국어 화면에서는 예시 환율로 어림한 원화를 함께 적는다 */
  const money = (usd: number) => formatUsd(usd, locale.value) + (locale.value === 'ko' ? `(약 ${formatWon(usd)})` : '')

  function paceText(goal: PacedGoal): string {
    const pace = paceOf(goal)
    if (pace.status === 'reached') return t('goals.paceReached')
    if (pace.status === 'overdue') return t('goals.paceOverdue', { remaining: money(pace.remaining) })
    return t('goals.paceMonthly', {
      amount: money(pace.perMonth),
      months: formatNumber(pace.monthsLeft, locale.value, 0)
    }, pace.monthsLeft)
  }

  return { paceOf, paceText }
}
