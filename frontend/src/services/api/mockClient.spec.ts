import { describe, it, beforeEach, expect } from 'vitest'
import { db } from '@/services/db/schema'
import { mockApiClient } from '@/services/api'
import { transactionRepository, portfolioRepository, userRepository } from '@/services/db/repositories'

const TEST_EMAIL = 'test@finlab.dev'

async function seedPortfolio() {
  const userId = await userRepository.create(TEST_EMAIL, 'USER')
  const portfolioId = await portfolioRepository.create({ userId, name: 'Test Portfolio', baseCurrency: 'USD' })

  await db.candles.bulkAdd([
    { symbol: 'AAPL', date: '2024-01-01', open: 100, high: 110, low: 95, close: 105, volume: 1000 },
    { symbol: 'AAPL', date: '2024-01-02', open: 105, high: 112, low: 104, close: 110, volume: 900 },
    { symbol: 'AAPL', date: '2024-01-03', open: 110, high: 120, low: 109, close: 118, volume: 950 }
  ])

  await transactionRepository.create({
    portfolioId,
    type: 'BUY',
    symbol: 'AAPL',
    qty: 10,
    price: 100,
    fee: 1,
    timestamp: new Date('2024-01-01T15:00:00Z')
  })

  return { userId, portfolioId }
}

describe('mockApiClient integrations', () => {
  beforeEach(async () => {
    await db.users.clear()
    await db.portfolios.clear()
    await db.transactions.clear()
    await db.holdings.clear()
    await db.candles.clear()
    await db.goals.clear()
    await db.plans.clear()
    await db.metricSnapshots.clear()
  })

  it('calculates holdings and metrics', async () => {
    const { portfolioId } = await seedPortfolio()

    const holdingsResponse = await mockApiClient.getHoldings(portfolioId)
    expect(holdingsResponse.success).toBe(true)
    expect(holdingsResponse.data).toHaveLength(1)
    expect(holdingsResponse.data?.[0]?.symbol).toBe('AAPL')

    const metricsResponse = await mockApiClient.getPortfolioMetrics(portfolioId)
    expect(metricsResponse.success).toBe(true)
    expect(metricsResponse.data?.totalValue).toBeGreaterThan(0)
    // 입금 기록이 없으면 잔액을 알 수 없다
    expect(metricsResponse.data?.cash).toBeNull()
  })

  it('reports the cash the dashboard shows, not zero', async () => {
    const { portfolioId } = await seedPortfolio()
    const timestamp = '2023-12-01T00:00:00.000Z'
    await mockApiClient.createTransaction({ portfolioId, type: 'DEPOSIT', qty: 5000, price: 1, fee: 0, timestamp })
    const metrics = await mockApiClient.getPortfolioMetrics(portfolioId)
    expect(metrics.data?.cash).toBe(3999)
  })

  it('uses the same percent-based Sharpe arithmetic in the mock API', async () => {
    const { portfolioId } = await seedPortfolio()
    await db.candles.clear()
    await db.candles.bulkAdd([100, 102, 102].map((close, i) => ({
      symbol: 'AAPL', date: `2024-01-0${i + 1}`, open: close, high: close,
      low: close, close, volume: 0
    })))
    // Closes 100 -> 102 -> 102 give [2, 0]%; Sharpe = (1 - 2/252) * sqrt(252).
    const metrics = await mockApiClient.getPortfolioMetrics(portfolioId)
    expect(metrics.success).toBe(true)
    expect(metrics.data?.sharpe).toBeCloseTo(15.7485197087, 10)
  })

  it('returns fee-inclusive holdings and unrealized PnL through the API', async () => {
    const { portfolioId } = await seedPortfolio()
    // 10 shares at 100 plus fee 1: cost 1001, average 100.1; marked at 118, PnL 179.
    const holdings = await mockApiClient.getHoldings(portfolioId)
    expect(holdings.success).toBe(true)
    expect(holdings.data?.[0]?.avgCost).toBe(100.1)
    expect(holdings.data?.[0]?.unrealizedPnL).toBe(179)
  })

  it('keeps zero metrics when a holding has no return history', async () => {
    const { portfolioId } = await seedPortfolio()
    await db.candles.clear()
    const metrics = await mockApiClient.getPortfolioMetrics(portfolioId)
    expect(metrics.success).toBe(true)
    expect(metrics.data).toMatchObject({ volatility: 0, sharpe: 0, maxDrawdown: 0 })
  })

  it('keeps holdings computable when a buy and its sale share the same minute', async () => {
    const { portfolioId } = await seedPortfolio()
    const timestamp = '2024-02-01T15:00:00.000Z'
    for (const type of ['BUY', 'SELL'] as const) {
      const response = await mockApiClient.createTransaction({ portfolioId, type, symbol: 'MSFT', qty: 1, price: 50, fee: 0, timestamp })
      expect(response.success).toBe(true)
    }
    const holdings = await mockApiClient.getHoldings(portfolioId)
    expect(holdings.success).toBe(true)
    expect(holdings.data?.map((holding) => holding.symbol)).toEqual(['AAPL'])
  })

  it('rejects a SELL that exceeds held shares so holdings stay computable', async () => {
    const { portfolioId } = await seedPortfolio()

    const oversell = await mockApiClient.createTransaction({
      portfolioId,
      type: 'SELL',
      symbol: 'AAPL',
      qty: 15,
      price: 120,
      fee: 0,
      timestamp: new Date('2024-01-03T15:00:00Z').toISOString()
    })
    expect(oversell.success).toBe(false)
    expect(oversell.error?.code).toBe('VALIDATION_ERROR')

    const unheld = await mockApiClient.createTransaction({
      portfolioId,
      type: 'SELL',
      symbol: 'MSFT',
      qty: 1,
      price: 300,
      fee: 0,
      timestamp: new Date('2024-01-03T15:00:00Z').toISOString()
    })
    expect(unheld.success).toBe(false)

    // 매수보다 이른 시점의 매도도 FIFO 순서상 보유 수량이 없으므로 거부된다
    const backdated = await mockApiClient.createTransaction({
      portfolioId,
      type: 'SELL',
      symbol: 'AAPL',
      qty: 1,
      price: 90,
      fee: 0,
      timestamp: new Date('2023-12-31T15:00:00Z').toISOString()
    })
    expect(backdated.success).toBe(false)

    const holdings = await mockApiClient.getHoldings(portfolioId)
    expect(holdings.success).toBe(true)
    expect(holdings.data?.[0]?.shares).toBe(10)

    const partial = await mockApiClient.createTransaction({
      portfolioId,
      type: 'SELL',
      symbol: 'AAPL',
      qty: 4,
      price: 120,
      fee: 0,
      timestamp: new Date('2024-01-03T15:00:00Z').toISOString()
    })
    expect(partial.success).toBe(true)
    expect((await mockApiClient.getHoldings(portfolioId)).data?.[0]?.shares).toBe(6)
  })

  // 이전 버전은 입력한 그대로 저장했으므로 브라우저에 소문자 심볼 행이 남아 있을 수 있다
  it('sells and values a holding stored earlier with a lowercase symbol', async () => {
    const { portfolioId } = await seedPortfolio()
    await db.transactions.clear()
    const trade = { portfolioId, price: 100, fee: 0 }
    await db.transactions.add({ ...trade, type: 'BUY', symbol: 'aapl', qty: 10, timestamp: new Date('2024-01-01T15:00:00Z') })
    await db.plans.add({ portfolioId, symbol: 'aapl', amountPerInterval: 50, interval: 'WEEKLY', startDate: new Date('2024-01-01'), isActive: true })

    const sold = await mockApiClient.createTransaction({
      ...trade, type: 'SELL', symbol: 'AAPL', qty: 4, timestamp: '2024-01-02T15:00:00.000Z'
    })
    expect(sold).toMatchObject({ success: true })
    const soldAsTyped = await mockApiClient.createTransaction({
      ...trade, type: 'SELL', symbol: 'aapl', qty: 1, timestamp: '2024-01-02T16:00:00.000Z'
    })
    expect(soldAsTyped.data?.symbol).toBe('AAPL')
    const bought = await mockApiClient.createTransaction({
      ...trade, type: 'BUY', symbol: 'aapl', qty: 1, timestamp: '2024-01-03T15:00:00.000Z'
    })
    expect(bought.data?.symbol).toBe('AAPL')

    const holdings = await mockApiClient.getHoldings(portfolioId)
    expect(holdings.data).toHaveLength(1)
    expect(holdings.data?.[0]).toMatchObject({ symbol: 'AAPL', shares: 6, marketValue: 6 * 118 })
    const listed = await mockApiClient.getTransactions(portfolioId)
    expect(listed.data?.map((tx) => tx.symbol)).toEqual(['AAPL', 'AAPL', 'AAPL', 'AAPL'])
    expect((await mockApiClient.getPlans(portfolioId)).data?.[0]?.symbol).toBe('AAPL')

    // 저장된 소문자 매수도 이후 매도가 의존하면 지울 수 없다
    const legacyId = listed.data!.at(-1)!.id
    expect((await mockApiClient.deleteTransaction(legacyId)).success).toBe(false)
  })

  it('rejects deleting a BUY that a later SELL depends on and keeps the stored rows', async () => {
    const { portfolioId } = await seedPortfolio()
    const [buy] = await transactionRepository.findByPortfolioId(portfolioId)

    const sell = await mockApiClient.createTransaction({
      portfolioId,
      type: 'SELL',
      symbol: 'AAPL',
      qty: 4,
      price: 120,
      fee: 0,
      timestamp: new Date('2024-01-03T15:00:00Z').toISOString()
    })
    expect(sell.success).toBe(true)

    const rejected = await mockApiClient.deleteTransaction(buy!.id!)
    expect(rejected.success).toBe(false)
    expect(rejected.error?.code).toBe('VALIDATION_ERROR')

    // 실패 시 저장된 거래는 그대로이고 holdings 계산도 계속 가능하다
    expect(await transactionRepository.findById(buy!.id!)).toBeDefined()
    expect(await transactionRepository.findByPortfolioId(portfolioId)).toHaveLength(2)
    const holdings = await mockApiClient.getHoldings(portfolioId)
    expect(holdings.success).toBe(true)
    expect(holdings.data?.[0]?.shares).toBe(6)
    expect((await mockApiClient.getPortfolioMetrics(portfolioId)).success).toBe(true)

    // 의존하는 매도를 먼저 지우면 매수도 삭제할 수 있다
    expect((await mockApiClient.deleteTransaction(sell.data!.id)).success).toBe(true)
    expect((await mockApiClient.deleteTransaction(buy!.id!)).success).toBe(true)
    expect((await mockApiClient.getHoldings(portfolioId)).data).toEqual([])
  })

  it('allows deleting a BUY when another BUY still covers the later SELL', async () => {
    const { portfolioId } = await seedPortfolio()
    const [firstBuy] = await transactionRepository.findByPortfolioId(portfolioId)

    await mockApiClient.createTransaction({
      portfolioId,
      type: 'BUY',
      symbol: 'AAPL',
      qty: 5,
      price: 105,
      fee: 0,
      timestamp: new Date('2024-01-02T15:00:00Z').toISOString()
    })
    await mockApiClient.createTransaction({
      portfolioId,
      type: 'SELL',
      symbol: 'AAPL',
      qty: 4,
      price: 120,
      fee: 0,
      timestamp: new Date('2024-01-03T15:00:00Z').toISOString()
    })

    const deleted = await mockApiClient.deleteTransaction(firstBuy!.id!)
    expect(deleted.success).toBe(true)
    expect((await mockApiClient.getHoldings(portfolioId)).data?.[0]?.shares).toBe(1)
  })

  it('still lets users delete rows from a ledger that was already invalid before validation existed', async () => {
    const { portfolioId } = await seedPortfolio()
    // 검증 도입 전에 저장된 초과 매도 두 건 (API 우회)
    const firstBad = await transactionRepository.create({
      portfolioId,
      type: 'SELL',
      symbol: 'AAPL',
      qty: 15,
      price: 120,
      fee: 0,
      timestamp: new Date('2024-01-03T15:00:00Z')
    })
    const secondBad = await transactionRepository.create({
      portfolioId,
      type: 'SELL',
      symbol: 'MSFT',
      qty: 1,
      price: 300,
      fee: 0,
      timestamp: new Date('2024-01-03T16:00:00Z')
    })
    expect((await mockApiClient.getHoldings(portfolioId)).success).toBe(false)

    expect((await mockApiClient.deleteTransaction(firstBad)).success).toBe(true)
    expect((await mockApiClient.deleteTransaction(secondBad)).success).toBe(true)
    expect((await mockApiClient.getHoldings(portfolioId)).data?.[0]?.shares).toBe(10)
  })

  it('creates and lists goals/plans', async () => {
    const { portfolioId } = await seedPortfolio()

    const goalResult = await mockApiClient.createGoal({
      portfolioId,
      name: 'Retirement',
      targetAmount: 200000,
      targetDate: new Date('2045-12-31').toISOString(),
      currentAmount: 10000
    })
    expect(goalResult.success).toBe(true)

    const goals = await mockApiClient.getGoals(portfolioId)
    expect(goals.success).toBe(true)
    expect(goals.data).toHaveLength(1)

    const planResult = await mockApiClient.createPlan({
      portfolioId,
      symbol: 'AAPL',
      amountPerInterval: 500,
      interval: 'MONTHLY',
      startDate: new Date('2024-01-01').toISOString(),
      isActive: true
    })
    expect(planResult.success).toBe(true)

    const plans = await mockApiClient.getPlans(portfolioId)
    expect(plans.success).toBe(true)
    expect(plans.data).toHaveLength(1)
  })
})
