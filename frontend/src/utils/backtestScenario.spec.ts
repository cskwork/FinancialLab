import { describe, expect, it } from 'vitest'
import { capitalForEveryPurchase, clampPeriod, hasScenarioQuery, invalidFields, periodLength, scenarioFromQuery, scenarioToQuery, type BacktestScenario } from './backtestScenario'

const scenario: BacktestScenario = {
  symbol: 'SPY', interval: 'MONTHLY', dcaAmount: 100, capital: 400, startDate: '2024-01-02', endDate: '2024-04-01'
}

describe('backtest scenario in the URL', () => {
  it('survives a round trip', () => {
    expect(scenarioFromQuery(scenarioToQuery(scenario))).toEqual(scenario)
  })

  it('accepts a plan link without cash or dates', () => {
    expect(scenarioFromQuery({ symbol: 'spy', interval: 'WEEKLY', dca: '300' })).toMatchObject({
      symbol: 'SPY', interval: 'WEEKLY', dcaAmount: 300, capital: undefined, startDate: undefined
    })
  })

  it.each([
    {}, { symbol: 'SPY' }, { symbol: 'SPY', interval: 'DAILY', dca: '5' },
    { symbol: 'SPY', interval: 'WEEKLY', dca: '-5' }, { symbol: 'SPY', interval: 'WEEKLY', dca: '1e400' },
    { symbol: ['SPY', 'QQQ'], interval: 'WEEKLY', dca: '5' }
  ])('ignores an unusable query %j', (query) => {
    expect(scenarioFromQuery(query)).toBeNull()
  })

  it('tells a broken link from a plain visit', () => {
    expect(hasScenarioQuery({ symbol: 'SPY', interval: 'WEEKLY', dca: 'abc' })).toBe(true)
    expect(hasScenarioQuery({ utm_source: 'mail' })).toBe(false)
  })

  it('drops malformed optional values', () => {
    const parsed = scenarioFromQuery({ ...scenarioToQuery(scenario), capital: 'abc', start: '2024-13-99', end: 'x' })
    expect(parsed).toMatchObject({ capital: undefined, startDate: undefined, endDate: undefined })
  })
})

describe('invalidFields', () => {
  it('names every field that blocks a run', () => {
    expect(invalidFields(scenario)).toEqual([])
    // v-model.number yields '' for an emptied number field
    expect(invalidFields({ ...scenario, capital: '' as unknown as number, dcaAmount: 0 })).toEqual(['capital', 'dcaAmount'])
    expect(invalidFields({ ...scenario, startDate: '2024-04-01', capital: 2e9 })).toEqual(['dates', 'capital'])
    expect(invalidFields({ ...scenario, endDate: '' })).toEqual(['dates'])
  })
})

describe('capitalForEveryPurchase', () => {
  const sessions = ['2024-01-02', '2024-01-31', '2024-02-01', '2024-03-01']

  it('covers one purchase per month in the period', () => {
    expect(capitalForEveryPurchase(sessions, 'MONTHLY', 100)).toBe(300)
  })

  it('falls back to a single purchase when the period has no sessions, so the period is reported instead of the amount', () => {
    expect(capitalForEveryPurchase([], 'MONTHLY', 100)).toBe(100)
  })

  it('never exceeds the largest amount the form accepts', () => {
    expect(capitalForEveryPurchase(sessions, 'MONTHLY', 1_000_000_000)).toBe(1_000_000_000)
  })
})

describe('the period the sample prices cover', () => {
  const range = { start: '2024-01-02', end: '2024-04-01' }

  it('rejects a period that reaches outside it', () => {
    expect(invalidFields({ ...scenario, startDate: '2020-01-01' }, range)).toEqual(['range'])
    expect(invalidFields({ ...scenario, endDate: '2024-12-31' }, range)).toEqual(['range'])
    expect(invalidFields(scenario, range)).toEqual([])
    expect(invalidFields({ ...scenario, startDate: '2024-05-01', endDate: '2024-04-01' }, range)).toEqual(['dates'])
  })

  it('shortens a longer request and says so', () => {
    expect(clampPeriod('2020-01-01', '2024-12-31', range)).toEqual({ startDate: range.start, endDate: range.end, shortened: true })
    expect(clampPeriod('2024-02-01', '2024-03-01', range)).toEqual({ startDate: '2024-02-01', endDate: '2024-03-01', shortened: false })
    expect(clampPeriod('2025-01-01', '2025-02-01', range)).toEqual({ startDate: '2025-01-01', endDate: '2025-02-01', shortened: false })
  })

  it('states its length the way people say it', () => {
    expect(periodLength('2024-01-02', '2024-04-01')).toEqual({ unit: 'months', count: 3 })
    expect(periodLength('2024-01-02', '2024-01-31')).toEqual({ unit: 'days', count: 30 })
  })
})

it('sets aside the exact cents for every purchase', () => {
  const days = Array.from({ length: 3 }, (_, i) => `2024-0${i + 1}-02`)
  expect(capitalForEveryPurchase(days, 'MONTHLY', 0.1)).toBe(0.3)
})
