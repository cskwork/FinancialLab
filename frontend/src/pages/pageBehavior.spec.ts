import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, nextTick, type App, type Component } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import i18n from '@/i18n'
import Decimal from 'decimal.js'
import { apiClient } from '@/services/api'
import { moneyUnit } from '@/composables/useMoneyUnit'
import { db } from '@/services/db/schema'
import { useAuthStore } from '@/stores/authStore'
import { useConfigStore } from '@/stores/configStore'
import { usePortfolioStore } from '@/stores/portfolioStore'
import { useGoalPlanStore } from '@/stores/goalPlanStore'
import { useTransactionStore } from '@/stores/transactionStore'
import { useAnalyticsStore } from '@/stores/analyticsStore'
import GoalsPlansPage from './GoalsPlansPage.vue'
import TransactionsPage from './TransactionsPage.vue'
import BacktestLabPage from './BacktestLabPage.vue'
import { runBacktest as computeBacktest } from '@/utils/backtest'

let app: App | undefined
let router: Router

async function settle() {
  for (let i = 0; i < 4; i++) {
    await new Promise(resolve => setTimeout(resolve, 0))
    await nextTick()
  }
}

async function mount(page: Component, path: string) {
  router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:pathMatch(.*)*', component: { render: () => null } }]
  })
  await router.push(path)
  const host = document.createElement('div')
  document.body.appendChild(host)
  app = createApp(page)
  // The active Pinia is shared with the stores prepared by each test.
  app.use(pinia).use(router).use(i18n).mount(host)
  await settle()
  return host
}

let pinia: ReturnType<typeof createPinia>

function input(host: HTMLElement, id: string, value: string) {
  const el = host.querySelector<HTMLInputElement | HTMLSelectElement>(`#${id}`)!
  el.value = value
  el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }))
}

async function openTransactionForm(host: HTMLElement) {
  host.querySelector<HTMLButtonElement>('[aria-controls="tx-entry"]')!.click()
  await nextTick()
  input(host, 'symbol', 'AAPL')
  input(host, 'qty', '2')
  input(host, 'price', '100')
  input(host, 'fee', '3')
  await nextTick()
}

async function submit(host: HTMLElement) {
  host.querySelector('form.entry-line')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  await settle()
}

beforeEach(() => {
  localStorage.clear()
  pinia = createPinia()
  setActivePinia(pinia)
  i18n.global.locale.value = 'en'
  const auth = useAuthStore()
  auth.user = { userId: 1, email: 'demo@finlab.app', role: 'USER', token: 'session' }
  auth.token = 'session'
  usePortfolioStore().currentPortfolio = {
    id: 1, userId: 1, name: 'Test', baseCurrency: 'USD',
    createdAt: '2026-10-28T00:00:00Z', updatedAt: '2026-10-28T00:00:00Z'
  }
  vi.spyOn(useGoalPlanStore(), 'fetchGoals').mockResolvedValue()
  vi.spyOn(useGoalPlanStore(), 'fetchPlans').mockResolvedValue()
  vi.spyOn(useTransactionStore(), 'fetchTransactions').mockResolvedValue()
  vi.spyOn(useAnalyticsStore(), 'fetchAnalytics').mockResolvedValue()
})

afterEach(() => {
  app?.unmount()
  app = undefined
  document.body.innerHTML = ''
  vi.restoreAllMocks()
})

describe('goal and plan forms', () => {
  it('accepts the default amounts and the four-decimal positive monetary boundary', async () => {
    const host = await mount(GoalsPlansPage, '/goals-plans')
    host.querySelector<HTMLButtonElement>('[aria-controls="goal-form"]')!.click()
    host.querySelector<HTMLButtonElement>('[aria-controls="plan-form"]')!.click()
    await nextTick()
    for (const [id, value] of [['goal-target', '10000'], ['plan-amount', '500']]) {
      const el = host.querySelector<HTMLInputElement>(`#${id}`)!
      expect(el.value).toBe(value)
      expect(el.min).toBe('0.0001')
      expect(el.step).toBe('0.0001')
      expect(new Decimal(el.value).minus(el.min).mod(el.step).isZero()).toBe(true)
      el.value = '0.0001'
      expect(el.checkValidity()).toBe(true)
      el.value = '0'
      expect(el.checkValidity()).toBe(false)
    }
    const current = host.querySelector<HTMLInputElement>('#goal-current')!
    expect(current.min).toBe('0')
    expect(current.step).toBe('0.0001')
    expect(current.checkValidity()).toBe(true)
  })

  it('adds savings, edits a goal and pauses a plan by sending the whole record back', async () => {
    const store = useGoalPlanStore()
    const goal = { id: 4, portfolioId: 1, name: 'Home', targetAmount: 1000, currentAmount: 0.1, targetDate: '2045-12-31T00:00:00Z' }
    const plan = { id: 7, portfolioId: 1, symbol: 'SPY', amountPerInterval: 300, interval: 'WEEKLY' as const, startDate: '2024-02-01T00:00:00Z', isActive: true }
    store.goals = [goal]
    store.plans = [plan]
    const updateGoal = vi.spyOn(apiClient, 'updateGoal').mockImplementation(async (id, body) => ({ success: true, data: { id, portfolioId: 1, ...body } }))
    const updatePlan = vi.spyOn(apiClient, 'updatePlan').mockImplementation(async (id, body) => ({ success: true, data: { id, portfolioId: 1, ...body } }))
    const host = await mount(GoalsPlansPage, '/goals-plans')
    const button = (label: string) => [...host.querySelectorAll('button')].find((el) => el.textContent?.trim() === label)!
    expect(host.textContent).toContain('due Dec 31, 2045')

    button('Add savings').click()
    await settle()
    input(host, 'goal-savings-4', '0.2')
    host.querySelector('.savings')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await settle()
    expect(updateGoal).toHaveBeenLastCalledWith(4, { name: 'Home', targetAmount: 1000, targetDate: '2045-12-31T00:00:00.000Z', currentAmount: 0.3 }, 'session')

    host.querySelector<HTMLButtonElement>('#goal-edit-4')!.click()
    await settle()
    expect(host.querySelector<HTMLInputElement>('#goal-date')!.value).toBe('2045-12-31')
    input(host, 'goal-name', 'House')
    const form = host.querySelector('#goal-form')!
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await settle()
    expect(updateGoal).toHaveBeenCalledTimes(2)
    expect(host.querySelector('h3')!.textContent).toBe('House')

    button('Pause').click()
    await settle()
    expect(updatePlan.mock.calls[0]![1]).toMatchObject({ isActive: false, startDate: plan.startDate })
    expect(button('Resume')).toBeDefined()
  })

  it('puts a new goal first and marks it as just saved', async () => {
    const store = useGoalPlanStore()
    store.goals = [{ id: 4, portfolioId: 1, name: 'Home', targetAmount: 1000, currentAmount: 0, targetDate: '2045-12-31T00:00:00Z' }]
    vi.spyOn(apiClient, 'createGoal').mockImplementation(async (body) => ({ success: true, data: { ...body, currentAmount: body.currentAmount ?? 0, id: 9 } }))
    const host = await mount(GoalsPlansPage, '/goals-plans')
    host.querySelector<HTMLButtonElement>('#goal-add')!.click()
    await nextTick()
    input(host, 'goal-name', 'Trip')
    host.querySelector('#goal-form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await settle()
    const rows = [...host.querySelectorAll('li[id^="goal-"]')]
    expect(rows.map(({ id }) => id)).toEqual(['goal-9', 'goal-4'])
    expect(rows[0]!.textContent).toContain('Just saved')
    expect(rows[1]!.textContent).not.toContain('Just saved')
  })

  it('takes won on the Korean page and stores dollars', async () => {
    i18n.global.locale.value = 'ko'
    const create = vi.spyOn(apiClient, 'createGoal').mockImplementation(async (body) => ({ success: true, data: { ...body, currentAmount: body.currentAmount ?? 0, id: 9 } }))
    const host = await mount(GoalsPlansPage, '/goals-plans')
    host.querySelector<HTMLButtonElement>('#goal-add')!.click()
    await nextTick()
    input(host, 'goal-name', '여행')
    input(host, 'goal-target', '3000000')
    await nextTick()
    expect(host.querySelector('#goal-target-other')!.textContent).toContain('$2,142.86')
    host.querySelector('#goal-form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await settle()
    expect(create.mock.calls[0]![0]).toMatchObject({ targetAmount: 2142.8571, currentAmount: 0 })
    expect(host.querySelector('#goal-9')!.textContent).toContain('3,000,000원')
  })

  it('reads a number typed as dollars as won once the visitor switches the unit', async () => {
    i18n.global.locale.value = 'ko'
    moneyUnit.value = 'USD'
    const host = await mount(GoalsPlansPage, '/goals-plans')
    host.querySelector<HTMLButtonElement>('#goal-add')!.click()
    await nextTick()
    input(host, 'goal-target', '3000000')
    host.querySelector<HTMLButtonElement>('.money-field .unit button')!.click()
    await nextTick()
    expect(host.querySelector<HTMLInputElement>('#goal-target')!.value).toBe('3000000')
    expect(host.querySelector('#goal-target-other')!.textContent).toContain('$2,142.86')
  })

  it('does not replace the session-expiry login destination with dashboard after portfolio loading', async () => {
    usePortfolioStore().currentPortfolio = null
    vi.spyOn(usePortfolioStore(), 'fetchPortfolios').mockImplementation(async () => {
      const original = router.currentRoute.value.fullPath
      useAuthStore().logout()
      await router.replace({ path: '/login', query: { redirect: original } })
    })
    await mount(GoalsPlansPage, '/goals-plans?view=plans#active')
    expect(router.currentRoute.value.path).toBe('/login')
    expect(router.currentRoute.value.query.redirect).toBe('/goals-plans?view=plans#active')
  })
})

describe('transaction amounts and submissions', () => {
  it('shows gross BUY cost and net SELL proceeds in the form and ledger', async () => {
    useTransactionStore().transactions = [
      { id: 1, portfolioId: 1, type: 'BUY', symbol: 'AAPL', qty: 2, price: 100, fee: 3, timestamp: '2026-10-27T00:00:00Z' },
      { id: 2, portfolioId: 1, type: 'SELL', symbol: 'AAPL', qty: 2, price: 100, fee: 3, timestamp: '2026-10-28T00:00:00Z' }
    ]
    const host = await mount(TransactionsPage, '/transactions')
    const rows = [...host.querySelectorAll('tbody tr')]
    expect(rows[0]!.querySelector('[data-label="Total"]')!.textContent).toContain('$197.00')
    expect(rows[1]!.querySelector('[data-label="Total"]')!.textContent).toContain('$203.00')
    await openTransactionForm(host)
    expect(host.querySelector('#transaction-total')!.textContent).toContain('$203.00')
    input(host, 'type', 'SELL')
    await nextTick()
    expect(host.querySelector('#transaction-total')!.textContent).toContain('$197.00')
  })

  it('records a deposit by its amount, without the trade fields typed before', async () => {
    const create = vi.spyOn(apiClient, 'createTransaction').mockResolvedValue({
      success: false, error: { code: 'VALIDATION_ERROR', message: 'Try again' }
    })
    const host = await mount(TransactionsPage, '/transactions')
    await openTransactionForm(host)
    input(host, 'type', 'DEPOSIT')
    await nextTick()
    expect(host.querySelector('#symbol')).toBeNull()
    input(host, 'amount', '500')
    await submit(host)
    expect(create.mock.calls[0]![0]).toMatchObject({ type: 'DEPOSIT', symbol: undefined, qty: 500, price: 1, fee: 3 })
  })

  it('asks again in the row before deleting and returns the focus when kept', async () => {
    useTransactionStore().transactions = [
      { id: 5, portfolioId: 1, type: 'DEPOSIT', qty: 500, price: 1, fee: 0, timestamp: '2026-10-27T00:00:00Z' }
    ]
    const remove = vi.spyOn(apiClient, 'deleteTransaction').mockResolvedValue({ success: true })
    const host = await mount(TransactionsPage, '/transactions')
    expect(host.querySelector('.strip .answer')!.textContent).toBe('$500.00')
    host.querySelector<HTMLButtonElement>('#tx-delete-5')!.click()
    await settle()
    const [confirm, keep] = [...host.querySelectorAll<HTMLButtonElement>('.confirm-strip button')]
    expect(document.activeElement).toBe(keep)
    keep!.click()
    await settle()
    expect(remove).not.toHaveBeenCalled()
    expect(document.activeElement?.id).toBe('tx-delete-5')
    host.querySelector<HTMLButtonElement>('#tx-delete-5')!.click()
    await settle()
    host.querySelector<HTMLButtonElement>('.confirm-strip button')!.click()
    await settle()
    expect(confirm).toBeDefined()
    expect(remove).toHaveBeenCalledOnce()
    expect(host.querySelector('tbody tr')).toBeNull()
  })

  it('moves the focus to the row that took the place of a deleted one, then to the heading', async () => {
    useTransactionStore().transactions = [5, 6, 7].map((id) => (
      { id, portfolioId: 1, type: 'DEPOSIT', qty: 500, price: 1, fee: 0, timestamp: `2026-10-2${id}T00:00:00Z` }
    ))
    vi.spyOn(apiClient, 'deleteTransaction').mockResolvedValue({ success: true })
    const host = await mount(TransactionsPage, '/transactions')
    const remove = async (id: number) => {
      host.querySelector<HTMLButtonElement>(`#tx-delete-${id}`)!.click()
      await settle()
      host.querySelector<HTMLButtonElement>('.confirm-strip button')!.click()
      await settle()
      return document.activeElement?.id
    }
    // 최신순: 7, 6, 5
    expect(await remove(6)).toBe('tx-delete-5')
    expect(await remove(5)).toBe('tx-delete-7')
    expect(await remove(7)).toBe('ledger-heading')
  })

  it('copies a row into a new entry', async () => {
    useTransactionStore().transactions = [
      { id: 5, portfolioId: 1, type: 'BUY', symbol: 'SPY', qty: 3, price: 480, fee: 1, timestamp: '2024-01-03T15:00:00Z', note: 'dip' }
    ]
    const host = await mount(TransactionsPage, '/transactions')
    host.querySelector<HTMLButtonElement>('.tx-actions button')!.click()
    await settle()
    expect(host.querySelector<HTMLInputElement>('#symbol')!.value).toBe('SPY')
    expect(host.querySelector<HTMLInputElement>('#note')!.value).toBe('dip')
    expect(host.querySelector('#transaction-total')!.textContent).toBe('$1,441.00')
  })

  it('reuses the live submit key after failure and rotates it for edited or successful new submissions', async () => {
    useConfigStore().setBackendMode('live')
    const create = vi.spyOn(apiClient, 'createTransaction').mockResolvedValue({
      success: false, error: { code: 'NETWORK_ERROR', message: 'Network unavailable' }
    })
    const host = await mount(TransactionsPage, '/transactions')
    await openTransactionForm(host)
    await submit(host)
    await submit(host)
    const first = create.mock.calls[0]![2]
    expect(first).toMatch(/^[0-9a-f]{8}-[0-9a-f-]{27}$/)
    expect(create.mock.calls[1]![2]).toBe(first)
    input(host, 'qty', '3')
    await nextTick()
    await submit(host)
    const edited = create.mock.calls[2]![2]
    expect(edited).not.toBe(first)
    create.mockResolvedValueOnce({ success: true, data: {
      id: 1, portfolioId: 1, type: 'BUY', symbol: 'AAPL', qty: 3, price: 100, fee: 3, timestamp: '2026-10-28T00:00:00Z'
    } })
    await submit(host)
    expect(create.mock.calls[3]![2]).toBe(edited)
    await openTransactionForm(host)
    await submit(host)
    expect(create.mock.calls[4]![2]).not.toBe(edited)
  })

  it('stores symbols in capitals so they match the sample prices', async () => {
    const before = await db.transactions.count()
    const host = await mount(TransactionsPage, '/transactions')
    await openTransactionForm(host)
    input(host, 'symbol', ' aapl ')
    await submit(host)
    await vi.waitFor(async () => expect(await db.transactions.count()).toBe(before + 1))
    expect((await db.transactions.toCollection().last())?.symbol).toBe('AAPL')
  })

  it('sends symbols to a connected server as typed, because its ledger is case-sensitive', async () => {
    useConfigStore().setBackendMode('live')
    const create = vi.spyOn(apiClient, 'createTransaction').mockResolvedValue({
      success: false, error: { code: 'VALIDATION_ERROR', message: 'Try again' }
    })
    const host = await mount(TransactionsPage, '/transactions')
    await openTransactionForm(host)
    input(host, 'symbol', ' aapl ')
    await submit(host)
    expect(create.mock.calls[0]![0].symbol).toBe('aapl')
  })

  it('leaves mock submissions free of idempotency keys', async () => {
    const create = vi.spyOn(apiClient, 'createTransaction').mockResolvedValue({
      success: false, error: { code: 'VALIDATION_ERROR', message: 'Try again' }
    })
    const host = await mount(TransactionsPage, '/transactions')
    await openTransactionForm(host)
    await submit(host)
    expect(create.mock.calls[0]![2]).toBeUndefined()
  })
})

describe('backtest links that cannot run', () => {
  beforeEach(async () => {
    await db.candles.clear()
    await db.candles.add({ symbol: 'SPY', date: '2024-01-02', open: 1, high: 1, low: 1, close: 1, volume: 1 })
  })

  it.each([
    ['dca=100&start=2025-03-20&end=2025-04-25', 'There are no prices for these dates.'],
    ['dca=abc', 'This link has a missing or unreadable symbol, interval or amount.']
  ])('explains %s', async (query, message) => {
    const host = await mount(BacktestLabPage, `/backtest?symbol=SPY&interval=WEEKLY&${query}`)
    await vi.waitFor(() => expect(host.querySelector('.results')!.textContent).toContain(message))
    expect(host.querySelector('#bt-amount-error')).toBeNull()
  })

  describe('with a full sample', () => {
    const ran = vi.fn()
    beforeEach(async () => {
      ran.mockClear()
      await db.candles.clear()
      await db.candles.bulkAdd(Array.from({ length: 60 }, (_, i) => {
        const date = new Date(Date.UTC(2024, 0, 2 + i)).toISOString().slice(0, 10)
        return { symbol: 'SPY', date, open: 100, high: 100, low: 100, close: 100 + i, volume: 1 }
      }))
      vi.stubGlobal('Worker', class {
        onmessage: ((event: { data: unknown }) => void) | null = null
        postMessage({ params }: { params: Parameters<typeof computeBacktest>[0] }) {
          ran(params)
          queueMicrotask(() => this.onmessage?.({ data: { type: 'success', data: computeBacktest(params) } }))
        }
        terminate() {}
      })
    })
    afterEach(() => vi.unstubAllGlobals())

    it('refuses dates without prices instead of quietly calculating a shorter period', async () => {
      const host = await mount(BacktestLabPage, '/backtest')
      await vi.waitFor(() => expect(host.querySelector('.verdict')).not.toBeNull())
      ran.mockClear()
      input(host, 'bt-start', '2020-01-02')
      await nextTick()
      expect(host.querySelector('#bt-date-error')!.textContent).toContain('Choose dates from Jan 2, 2024 to Mar 1, 2024.')
      expect(host.querySelector<HTMLButtonElement>('.run-btn')!.disabled).toBe(true)
      host.querySelector('.form-grid')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
      await settle()
      expect(ran).not.toHaveBeenCalled()
      host.querySelector<HTMLButtonElement>('#bt-date-error button')!.click()
      await nextTick()
      expect(host.querySelector<HTMLInputElement>('#bt-start')!.value).toBe('2024-01-02')
      expect(host.querySelector<HTMLButtonElement>('.run-btn')!.disabled).toBe(false)
    })

    it('says so when a link asks for a longer period than the prices cover', async () => {
      const host = await mount(BacktestLabPage, '/backtest?symbol=SPY&interval=MONTHLY&dca=70&start=2020-01-02&end=2024-03-01')
      await vi.waitFor(() => expect(host.querySelector('.shortened')?.textContent).toContain('Only Jan 2, 2024 to Mar 1, 2024 was calculated'))
      expect(router.currentRoute.value.query.start).toBe('2024-01-02')
    })

    it.each(['', '0'])('needs only the monthly amount: starting cash "%s" covers every buy', async (capital) => {
      const host = await mount(BacktestLabPage, '/backtest')
      await vi.waitFor(() => expect(host.querySelector('.verdict')).not.toBeNull())
      input(host, 'bt-dca', '70')
      input(host, 'bt-capital', capital)
      await nextTick()
      expect(host.querySelector('.schedule')!.textContent).toBe('3 buys, $210.00 in all.')
      host.querySelector('.form-grid')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
      await vi.waitFor(() => expect(ran.mock.lastCall![0]).toMatchObject({ dcaAmount: 70, initialCapital: 210 }))
      await vi.waitFor(() => expect(host.querySelector('.verdict-lead')?.textContent).toContain('Putting in $210.00 over 60 days, in 3 buys'))
    })

    it('keeps a starting cash written in an older link', async () => {
      const host = await mount(BacktestLabPage, '/backtest?symbol=SPY&interval=MONTHLY&dca=70&capital=400&start=2024-01-02&end=2024-03-01')
      await vi.waitFor(() => expect(host.querySelector('.verdict')).not.toBeNull())
      expect(ran.mock.lastCall![0]).toMatchObject({ initialCapital: 400 })
      expect(host.querySelector<HTMLInputElement>('#bt-capital')!.value).toBe('400')
      expect(host.querySelector('.verdict-basis')!.textContent).toContain('$190.00 of unspent cash')
    })
  })
})
