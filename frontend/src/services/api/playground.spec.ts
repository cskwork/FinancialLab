import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import openapi from '../../../public/docs/openapi.json'
import { db } from '@/services/db/schema'
import { ensureDemoPortfolio } from '@/utils/seedLoader'
import { parseSpec, type OpenApiSpec } from '@/utils/openApiSpec'
import { callLive, callMock, isMockable } from './playground'

// vitest는 frontend/에서 실행된다
const contract = readFileSync(resolve(process.cwd(), '../contract/README.md'), 'utf8')
const operations = parseSpec(openapi as unknown as OpenApiSpec)
const operation = (id: string) => operations.find(({ operationId }) => operationId === id)!
const send = (id: string, params: Record<string, string>, body: unknown = operation(id).bodyExample, session = SESSION) =>
  callMock({ operation: operation(id), url: '', params, body }, session)

let SESSION = { userId: 0, token: 't' }
let portfolioId = 0

beforeEach(async () => {
  setActivePinia(createPinia())
  await Promise.all(db.tables.map((table) => table.clear()))
  await db.candles.add({ symbol: 'SPY', date: '2024-03-25', open: 1, high: 1, low: 1, close: 1, volume: 1 })
  portfolioId = (await ensureDemoPortfolio('en')).demoPortfolioId
  SESSION = { userId: (await db.portfolios.get(portfolioId))!.userId, token: 't' }
})

describe('API contract in the playground', () => {
  it('lists every endpoint of contract/README.md and can run each one in the mock', () => {
    const documented = [...contract.matchAll(/^\| (GET|POST|PUT|PATCH|DELETE) `([^`?]+)`/gm)].map(([, method, path]) => `${method} ${path}`)
    const listed = operations.map(({ method, path }) => `${method} ${path}`)
    expect(documented.length).toBeGreaterThan(15)
    expect(listed.toSorted()).toEqual([...new Set(documented)].toSorted())
    expect(operations.filter(({ operationId }) => !isMockable(operationId))).toEqual([])
  })

  it('answers every operation with its documented success status when the bundled example is sent', async () => {
    const [transaction] = await db.transactions.where('portfolioId').equals(portfolioId).reverse().sortBy('timestamp')
    const goal = await db.goals.toCollection().first()
    const plan = await db.plans.toCollection().first()
    const ids: Record<string, number> = { transactions: transaction!.id!, goals: goal!.id!, plans: plan!.id! }
    // 포트폴리오 삭제는 다른 기록까지 지우므로 마지막에 보낸다
    const ordered = operations.toSorted((a, b) => Number(a.operationId === 'deletePortfolio') - Number(b.operationId === 'deletePortfolio'))

    for (const { operationId, path, parameters, bodyExample, responses } of ordered) {
      const id = String(ids[path.split('/')[2]!] && path.split('/').length === 4 ? ids[path.split('/')[2]!] : portfolioId)
      const params = Object.fromEntries(parameters.map(({ name, example }) => [name, name === 'id' ? id : example]))
      const body = bodyExample && 'portfolioId' in (bodyExample as object) ? { ...(bodyExample as object), portfolioId } : bodyExample
      const result = await send(operationId, params, body)
      expect(result.status, `${operationId}: ${JSON.stringify(result.body)}`).toBe(Number(responses[0]!.status))
    }
  })

  it('answers failures as status codes instead of throwing', async () => {
    const id = String(portfolioId)
    expect(await send('getHoldings', { id }, undefined, null as never)).toMatchObject({ status: 401 })
    expect(await send('getHoldings', { id: '99999' })).toMatchObject({ status: 404 })
    expect(await send('getHoldings', { id: 'abc' })).toMatchObject({ status: 400 })
    expect(await send('deleteGoal', { id: '99999' })).toMatchObject({ status: 404 })
    expect(await send('deleteTransaction', { id: '99999' })).toMatchObject({ status: 404 })
    expect(await send('createGoal', { id }, { portfolioId: portfolioId + 1 })).toMatchObject({ status: 400 })
    expect(await send('createTransaction', { id }, { type: 'SELL', symbol: 'AAPL', qty: 1000, price: 1, timestamp: '2024-03-28T00:00:00Z' }))
      .toMatchObject({ status: 400 })
    expect(await send('createTransaction', { id }, null)).toMatchObject({ status: 400 })
  })

  it('filters transactions the way the query says', async () => {
    const result = await send('listTransactions', { id: String(portfolioId), type: 'SELL', symbol: 'spy', startDate: '', endDate: '' })
    expect(result.body).toHaveLength(1)
  })

  it('shows a live error response as it came, including a body that is not JSON', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<h1>Bad gateway</h1>', { status: 502 })))
    const request = { operation: operation('listGoals'), url: '/v1/portfolios/1/goals', params: { id: '1' }, body: undefined }
    expect(await callLive(request, 'http://localhost:8080/', SESSION)).toEqual({ status: 502, body: '<h1>Bad gateway</h1>' })
    expect(fetch).toHaveBeenCalledWith('http://localhost:8080/v1/portfolios/1/goals', expect.objectContaining({
      method: 'GET', headers: expect.objectContaining({ Authorization: 'Bearer t' }), body: undefined
    }))
    vi.unstubAllGlobals()
  })
})
