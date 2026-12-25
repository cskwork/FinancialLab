import { describe, expect, it } from 'vitest'
import type { GoalResponse, PlanResponse } from '@/services/api/schemas'
import { monthlyAmount, monthlyBudget, nextBuyDay, storedDay } from './planSchedule'

const plan = (over: Partial<PlanResponse> = {}): PlanResponse => ({
  id: 1, portfolioId: 1, symbol: 'SPY', amountPerInterval: 300, interval: 'MONTHLY',
  startDate: '2024-01-31T00:00:00.000Z', isActive: true, ...over
})
const goal = (over: Partial<GoalResponse> = {}): GoalResponse => ({
  id: 1, portfolioId: 1, name: 'Home', targetAmount: 1200, currentAmount: 0, targetDate: '2025-01-15T00:00:00.000Z', ...over
})

describe('plan schedule', () => {
  it('reads the stored calendar day in every time zone', () => {
    expect(storedDay('2024-01-01T00:00:00.000Z')).toBe('2024-01-01')
  })

  it.each([
    ['2024-01-10', '2024-01-31'],
    ['2024-01-31', '2024-01-31'],
    ['2024-02-01', '2024-02-29'],
    ['2024-04-30', '2024-04-30'],
    ['2024-12-31', '2024-12-31'],
    ['2025-02-10', '2025-02-28']
  ])('finds the next monthly buy from %s', (today, expected) => {
    expect(nextBuyDay(plan(), today)).toBe(expected)
  })

  it('rolls over the year when this month has already been bought', () => {
    expect(nextBuyDay(plan({ startDate: '2024-01-05T00:00:00.000Z' }), '2024-12-06')).toBe('2025-01-05')
  })

  it('steps weekly buys in whole weeks from the start date', () => {
    const weekly = plan({ interval: 'WEEKLY', startDate: '2024-02-01T00:00:00.000Z' })
    expect(nextBuyDay(weekly, '2024-02-01')).toBe('2024-02-01')
    expect(nextBuyDay(weekly, '2024-02-02')).toBe('2024-02-08')
    expect(nextBuyDay(weekly, '2024-02-08')).toBe('2024-02-08')
  })

  it('has no next buy once a plan is paused or over', () => {
    expect(nextBuyDay(plan({ isActive: false }), '2024-01-01')).toBeNull()
    expect(nextBuyDay(plan({ endDate: '2024-03-15T00:00:00.000Z' }), '2024-03-16')).toBeNull()
    expect(nextBuyDay(plan({ endDate: '2024-03-15T00:00:00.000Z' }), '2024-03-01')).toBeNull()
  })

  it('spreads 52 weekly buys over 12 months', () => {
    expect(monthlyAmount(plan({ interval: 'WEEKLY' }))).toBe(1300)
  })

  it('compares only goals still saving with plans still buying', () => {
    const budget = monthlyBudget(
      [goal(), goal({ currentAmount: 1200 }), goal({ targetDate: '2023-01-01T00:00:00.000Z' })],
      [plan({ amountPerInterval: 150 }), plan({ isActive: false })],
      '2024-01-15'
    )
    expect(budget).toEqual({ needed: 100, planned: 150, difference: 50 })
  })
})
