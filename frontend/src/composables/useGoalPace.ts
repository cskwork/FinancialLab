/** 목표의 월 필요 금액을 현재 언어의 문장으로 바꾼다 */

import { useI18n } from 'vue-i18n'
import type { GoalResponse } from '@/services/api/schemas'
import { goalPace } from '@/utils/goalPace'
import { formatNumber, formatUsd } from '@/utils/localeFormat'

type PacedGoal = Pick<GoalResponse, 'currentAmount' | 'targetAmount' | 'targetDate'>

export function useGoalPace() {
  const { t, locale } = useI18n()

  const paceOf = (goal: PacedGoal) => goalPace(goal.currentAmount, goal.targetAmount, new Date(goal.targetDate))

  function paceText(goal: PacedGoal): string {
    const pace = paceOf(goal)
    if (pace.status === 'reached') return t('goals.paceReached')
    if (pace.status === 'overdue') return t('goals.paceOverdue', { remaining: formatUsd(pace.remaining, locale.value) })
    return t('goals.paceMonthly', {
      amount: formatUsd(pace.perMonth, locale.value),
      months: formatNumber(pace.monthsLeft, locale.value, 0)
    }, pace.monthsLeft)
  }

  return { paceOf, paceText }
}
