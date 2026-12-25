import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, nextTick, type App } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import openapi from '../../public/docs/openapi.json'
import i18n from '@/i18n'
import { db } from '@/services/db/schema'
import { useAuthStore } from '@/stores/authStore'
import { usePortfolioStore } from '@/stores/portfolioStore'
import { DEMO_EMAIL } from '@/utils/seedLoader'
import ApiPlaygroundPage from './ApiPlaygroundPage.vue'

let app: App | undefined
let host: HTMLElement

async function open(op: string) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:pathMatch(.*)*', component: { render: () => null } }]
  })
  await router.push(`/api-playground?op=${op}`)
  host = document.body.appendChild(document.createElement('div'))
  app = createApp(ApiPlaygroundPage)
  app.use(createPinia()).use(router).use(i18n)
  await useAuthStore().login(DEMO_EMAIL)
  await usePortfolioStore().fetchPortfolios()
  app.mount(host)
}

const field = (id: string) => host.querySelector<HTMLInputElement | HTMLTextAreaElement>(`#${id}`)!
const body = () => JSON.parse(field('request-body').value)

async function type(id: string, value: string) {
  field(id).value = value
  field(id).dispatchEvent(new Event('input', { bubbles: true }))
  await nextTick()
}

async function send() {
  host.querySelector('form.request')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  await vi.waitFor(() => expect(host.querySelector('.response-head .fig')?.textContent).toBe('200'))
}

beforeEach(async () => {
  localStorage.clear()
  setActivePinia(createPinia())
  i18n.global.locale.value = 'en'
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(openapi))))
  await Promise.all(db.tables.map((table) => table.clear()))
})

afterEach(() => {
  app?.unmount()
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})

describe('requests that edit a stored record', () => {
  let userId: number
  let first: number
  let second: number

  beforeEach(async () => {
    await useAuthStore().login(DEMO_EMAIL)
    userId = useAuthStore().currentUserId!
    await Promise.all([db.portfolios, db.goals, db.plans].map((table) => table.clear()))
    const now = new Date()
    ;[first, second] = await Promise.all(
      ['My savings', 'Second'].map((name) => db.portfolios.add({ userId, name, baseCurrency: 'EUR', createdAt: now, updatedAt: now }))
    ) as [number, number]
  })

  const addPlan = (portfolioId: number, symbol: string, endDate?: Date) =>
    db.plans.add({ portfolioId, symbol, amountPerInterval: 500, interval: 'MONTHLY', startDate: new Date('2024-01-01'), ...(endDate && { endDate }), isActive: true }) as Promise<number>

  // PUT은 전체를 교체한다. 명세의 예시에 없는 endDate도 본문에 있어야 저장된 종료일이 지워지지 않는다
  it.each(['updatePlan', 'updateGoal', 'updatePortfolio'])('%s changes nothing when the prefilled body is sent as it is', async (op) => {
    await addPlan(first, 'AAPL', new Date('2030-06-30'))
    await db.goals.add({ portfolioId: first, name: 'Home', targetAmount: 1000, targetDate: new Date('2045-12-31'), currentAmount: 5 })
    const stored = async () => [
      await db.plans.toArray(),
      await db.goals.toArray(),
      (await db.portfolios.toArray()).map(({ name, baseCurrency }) => ({ name, baseCurrency }))
    ]
    const before = await stored()
    await open(op)
    await vi.waitFor(() => expect(Object.values(body())).toContain({ updatePlan: 'AAPL', updateGoal: 'Home', updatePortfolio: 'My savings' }[op]))
    await send()
    expect(await stored()).toEqual(before)
  })

  it('leaves endDate out for an open-ended plan, and finds plans of the other portfolios', async () => {
    const mine = await addPlan(first, 'AAPL')
    const other = await addPlan(second, 'MSFT', new Date('2031-01-01'))
    await open('updatePlan')
    await vi.waitFor(() => expect(body().symbol).toBe('AAPL'))
    expect(field('param-id').value).toBe(String(mine))
    expect(body()).not.toHaveProperty('endDate')
    await type('param-id', String(other))
    expect(body()).toMatchObject({ symbol: 'MSFT', endDate: '2031-01-01T00:00:00.000Z' })
  })

  it('fills the body from the record as it was just saved', async () => {
    const plan = await addPlan(first, 'AAPL', new Date('2030-06-30'))
    const other = await addPlan(first, 'MSFT')
    await open('updatePlan')
    await vi.waitFor(() => expect(body().symbol).toBe('AAPL'))
    await type('request-body', JSON.stringify({ ...body(), isActive: false }))
    await send()
    expect(await db.plans.get(plan)).toMatchObject({ isActive: false, endDate: new Date('2030-06-30') })
    await type('param-id', String(other))
    expect(body()).toMatchObject({ symbol: 'MSFT', isActive: true })
    await type('param-id', String(plan))
    await vi.waitFor(() => expect(body()).toMatchObject({ symbol: 'AAPL', isActive: false }))
  })
})
