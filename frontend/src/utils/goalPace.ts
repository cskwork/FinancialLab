/**
 * 목표 달성 속도
 * 투자 수익을 가정하지 않고, 남은 금액을 남은 달 수로 나눈 월 필요 금액을 계산한다.
 */

export type GoalPace =
  | { status: 'reached' }
  | { status: 'overdue'; remaining: number }
  | { status: 'saving'; remaining: number; monthsLeft: number; perMonth: number }

export function goalPace(currentAmount: number, targetAmount: number, targetDate: Date, today = new Date()): GoalPace {
  const remaining = targetAmount - currentAmount
  if (remaining <= 0) return { status: 'reached' }

  // 목표일은 날짜만 의미가 있으므로 저장 형식(UTC 자정)의 날짜로 비교한다
  const target = targetDate.toISOString().slice(0, 10)
  const now = [today.getFullYear(), today.getMonth() + 1, today.getDate()]
  const todayKey = now.map((part) => String(part).padStart(2, '0')).join('-')
  if (target < todayKey) return { status: 'overdue', remaining }

  const [year, month, day] = target.split('-').map(Number) as [number, number, number]
  const wholeMonths = (year - now[0]!) * 12 + (month - now[1]!) - (day < now[2]! ? 1 : 0)
  const monthsLeft = Math.max(1, wholeMonths)
  return { status: 'saving', remaining, monthsLeft, perMonth: remaining / monthsLeft }
}
