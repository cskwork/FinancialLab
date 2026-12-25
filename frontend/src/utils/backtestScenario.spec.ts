import { describe, expect, it } from 'vitest'
import { capitalForEveryPurchase, hasScenarioQuery, invalidFields, scenarioFromQuery, scenarioToQuery, type BacktestScenario } from './backtestScenario'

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
