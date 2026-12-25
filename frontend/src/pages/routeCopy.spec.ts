import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { createApp, nextTick, type App, type Component } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import i18n from '@/i18n'
import { db } from '@/services/db/schema'
import { goalRepository, planRepository, portfolioRepository, transactionRepository } from '@/services/db/repositories'
import { useAuthStore, DEMO_PASSWORD } from '@/stores/authStore'
import { apiClient, mockApiClient, LoginRequestSchema } from '@/services/api'
import { useConfigStore } from '@/stores/configStore'
import { DEMO_EMAIL, DEMO_PORTFOLIO_NAME } from '@/utils/seedLoader'
import ko from '@/locales/ko.json'
import en from '@/locales/en.json'
import openapi from '../../public/docs/openapi.json'
import LandingPage from './LandingPage.vue'
import LoginPage from './LoginPage.vue'
import DashboardPage from './DashboardPage.vue'
import TransactionsPage from './TransactionsPage.vue'
import GoalsPlansPage from './GoalsPlansPage.vue'
import BacktestLabPage from './BacktestLabPage.vue'
import ApiPlaygroundPage from './ApiPlaygroundPage.vue'
import DocsPage from './DocsPage.vue'
import CoverageReportPage from './CoverageReportPage.vue'
import MethodsPage from './MethodsPage.vue'
import NotFoundPage from './NotFoundPage.vue'

type Locale = 'ko' | 'en'

const HANGUL = /[가-힣]/
let mounted: App | null = null
let missingKeys: string[] = []

async function settle() {
  for (let i = 0; i < 6; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0))
    await nextTick()
  }
}

async function render(page: Component, locale: Locale, setup?: () => Promise<void>) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:pathMatch(.*)*', component: { render: () => null } }]
  })
  useConfigStore().setLocale(locale)
  i18n.global.locale.value = locale
  if (setup) await setup()

  const app = createApp(page)
  app.use(pinia).use(router).use(i18n)
  await router.push('/')
  const host = document.createElement('div')
  document.body.appendChild(host)
  app.mount(host)
  mounted = app
  await settle()
  return host
}

// 화면 문구 + 보조 기술용 속성. 언어 선택기의 '한국어' 항목(lang="ko")은 언어 이름이므로 제외한다.
function visibleCopy(host: HTMLElement): string {
  const clone = host.cloneNode(true) as HTMLElement
  clone.querySelectorAll('[lang="ko"]').forEach((el) => el.remove())
  const attrs = [...clone.querySelectorAll('[aria-label],[title],[placeholder],[alt]')].flatMap((el) =>
    ['aria-label', 'title', 'placeholder', 'alt'].map((name) => el.getAttribute(name) ?? '')
  )
  return [clone.textContent ?? '', ...attrs].join('\n')
}

// 앱이 써 둔 예시 이름과 사용자가 직접 쓴 이름을 함께 만든다.
const STORED_GOAL_NAMES = ['Retirement 2045', '내 집 마련']

async function loginDemoWithSampleNamedRecords() {
  const auth = useAuthStore()
  expect(await auth.login(DEMO_EMAIL)).toBe(true)
  const portfolioId = await portfolioRepository.create({ userId: auth.currentUserId!, name: DEMO_PORTFOLIO_NAME, baseCurrency: 'USD' })
  await goalRepository.create({
    portfolioId,
    name: 'Retirement 2045',
    targetAmount: 250000,
    targetDate: new Date('2045-12-31'),
    currentAmount: 45000
  })
  await goalRepository.create({
    portfolioId,
    name: '내 집 마련',
    targetAmount: 80000,
    targetDate: new Date('2030-06-30'),
    currentAmount: 5000
  })
  await planRepository.create({
    portfolioId,
    symbol: 'SPY',
    amountPerInterval: 300,
    interval: 'WEEKLY',
    startDate: new Date('2024-02-01'),
    isActive: true
  })
  await transactionRepository.create({
    portfolioId,
    type: 'BUY',
    symbol: 'AAPL',
    qty: 50,
    price: 185.64,
    fee: 2.5,
    timestamp: new Date('2024-01-02T14:30:00.000Z'),
    note: '첫 AAPL 매수'
  })
}

const routes: Array<[string, Component, string, string]> = [
  ['landing', LandingPage, 'Open the demo portfolio', '데모 포트폴리오 열기'],
  ['login', LoginPage, 'Portfolio Management Demo', '포트폴리오 관리 데모'],
  ['dashboard', DashboardPage, 'Please login to view your portfolio', '포트폴리오를 보려면 로그인하세요'],
  ['transactions', TransactionsPage, 'Please login to view transactions', '거래 내역을 보려면 로그인하세요'],
  ['goals-plans', GoalsPlansPage, 'Log in to manage goals and plans.', '로그인 후 목표와 계획을 관리할 수 있습니다.'],
  ['backtest', BacktestLabPage, 'Run Backtest', '계산하기'],
  ['api-playground', ApiPlaygroundPage, 'Choose an operation to see its fields and send it.', '작업을 고르면 필드를 확인하고'],
  ['docs', DocsPage, 'Documentation Hub', '문서 허브'],
  ['docs-methods', MethodsPage, 'the oldest shares first', '가장 먼저 산 주식부터'],
  ['docs-coverage', CoverageReportPage, 'Least covered first.', '커버리지가 낮은 순서입니다.'],
  ['not-found', NotFoundPage, 'FinLab has no page at', '주소에는 페이지가 없습니다']
]

describe('route copy in both languages', () => {
  beforeEach(async () => {
    localStorage.clear()
    missingKeys = []
    i18n.global.setMissingHandler((_locale, key) => {
      missingKeys.push(key)
      return key
    })
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ paths: {} }))))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await Promise.all([db.users.clear(), db.portfolios.clear(), db.transactions.clear(), db.goals.clear(), db.plans.clear()])
  })

  afterEach(() => {
    mounted?.unmount()
    mounted = null
    document.body.innerHTML = ''
    i18n.global.setMissingHandler(null)
    i18n.global.locale.value = 'en'
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it.each(routes)('%s renders English copy without Korean leftovers', async (_name, page, english) => {
    const copy = visibleCopy(await render(page, 'en'))
    expect(copy).toContain(english)
    expect(copy.match(new RegExp(`.{0,30}${HANGUL.source}.{0,30}`, 'g')) ?? []).toEqual([])
    expect(missingKeys).toEqual([])
  })

  it.each(routes)('%s renders Korean copy', async (_name, page, _english, korean) => {
    const copy = visibleCopy(await render(page, 'ko'))
    expect(copy).toContain(korean)
    expect(missingKeys).toEqual([])
  })

  it('requires a nonempty password in the login request schema', () => {
    expect(LoginRequestSchema.safeParse({ email: DEMO_EMAIL }).success).toBe(false)
    expect(LoginRequestSchema.safeParse({ email: DEMO_EMAIL, password: '' }).success).toBe(false)
    expect(LoginRequestSchema.safeParse({ email: DEMO_EMAIL, password: 'visitor-password' }).success).toBe(true)
  })

  it.each([
    { label: 'accepts 72 ASCII bytes', password: 'x'.repeat(72), valid: true },
    { label: 'rejects 73 ASCII bytes', password: 'x'.repeat(73), valid: false },
    { label: 'accepts 24 Korean characters (72 UTF-8 bytes)', password: '가'.repeat(24), valid: true },
    { label: 'rejects 25 Korean characters (75 UTF-8 bytes)', password: '가'.repeat(25), valid: false }
  ])('$label', ({ password, valid }) => {
    const result = LoginRequestSchema.safeParse({ email: DEMO_EMAIL, password })
    expect(result.success).toBe(valid)
    if (!result.success) expect(JSON.stringify(result.error.issues)).not.toContain(password)
  })

  it('rejects passwords beyond the BCrypt byte limit before fetch without exposing their value', async () => {
    setActivePinia(createPinia())
    useConfigStore().setBackendMode('live')
    const password = '가'.repeat(25)
    const result = await apiClient.login({ email: DEMO_EMAIL, password })
    expect(result).toMatchObject({ success: false, error: { code: 'VALIDATION_ERROR' } })
    expect(JSON.stringify(result)).not.toContain(password)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('keeps one-click mock login and never stores a password', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const auth = useAuthStore()
    expect(await auth.login(DEMO_EMAIL)).toBe(true)
    expect((await apiClient.login({ email: DEMO_EMAIL, password: DEMO_PASSWORD })).success).toBe(true)
    expect(auth.isAuthenticated).toBe(true)
    expect(JSON.stringify(pinia.state.value)).not.toContain(DEMO_PASSWORD)
    expect(JSON.stringify({ ...localStorage })).not.toContain(DEMO_PASSWORD)
    const users = await db.users.toArray()
    expect(users).toHaveLength(1)
    expect(users[0]).not.toHaveProperty('password')
    expect(JSON.stringify(users)).not.toContain(DEMO_PASSWORD)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('accepts a mock demo password without persisting it', async () => {
    const password = 'mock-visitor-password'
    const response = await mockApiClient.login({ email: DEMO_EMAIL, password })
    expect(response.success).toBe(true)
    expect(JSON.stringify(await db.users.toArray())).not.toContain(password)
    expect(JSON.stringify(response)).not.toContain(password)
  })

  it('runs the API Playground bundled login example in mock mode without inventing or storing a password', async () => {
    setActivePinia(createPinia())
    const request = openapi.paths['/v1/auth/login'].post.requestBody.content['application/json'].example
    expect(request).toEqual({ email: DEMO_EMAIL })
    const response = await apiClient.login(request)
    expect(response).toMatchObject({ success: true, data: { email: DEMO_EMAIL } })
    expect(fetch).not.toHaveBeenCalled()
    const users = await db.users.toArray()
    expect(users).toHaveLength(1)
    expect(users[0]).not.toHaveProperty('password')
    expect(JSON.stringify(users)).not.toContain(DEMO_PASSWORD)
    expect(JSON.stringify({ ...localStorage })).not.toContain('password')
  })

  it('rejects passwordless live login without sending a request or using demo credentials', async () => {
    setActivePinia(createPinia())
    useConfigStore().setBackendMode('live')
    const response = await apiClient.login({ email: DEMO_EMAIL })
    expect(response).toMatchObject({ success: false, error: { code: 'VALIDATION_ERROR' } })
    expect(await useAuthStore().login(DEMO_EMAIL)).toBe(false)
    expect(useAuthStore().isAuthenticated).toBe(false)
    expect(fetch).not.toHaveBeenCalled()
    expect(localStorage.getItem('auth_token')).toBeNull()
  })

  it('sends email and password in live mode and stores only the parsed session response', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    useConfigStore().setBackendMode('live')
    useConfigStore().setBackendUrl('http://localhost:8080')
    const password = 'transient-test-password'
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({
      userId: 1, email: DEMO_EMAIL, role: 'USER', token: 'signed-token', password
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    vi.stubGlobal('fetch', fetchMock)
    expect(await useAuthStore().login(DEMO_EMAIL, password)).toBe(true)
    expect(fetchMock).toHaveBeenCalledWith('http://localhost:8080/v1/auth/login', expect.objectContaining({
      method: 'POST', body: JSON.stringify({ email: DEMO_EMAIL, password })
    }))
    expect(useAuthStore().token).toBe('signed-token')
    expect(localStorage.getItem('auth_token')).toBe('signed-token')
    expect(JSON.stringify(pinia.state.value)).not.toContain(password)
    expect(JSON.stringify({ ...localStorage })).not.toContain(password)
    expect(console.error).not.toHaveBeenCalled()
  })

  it('labels the live password field, reports errors accessibly, and clears input after submission', async () => {
    const host = await render(LoginPage, 'en', async () => {
      useConfigStore().setBackendMode('live')
      vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
        type: 'about:blank', title: 'Unauthorized', status: 401, instance: '/v1/auth/login',
        detail: '이메일 또는 비밀번호가 올바르지 않습니다', code: 'INVALID_CREDENTIALS',
        message: '이메일 또는 비밀번호가 올바르지 않습니다'
      }), { status: 401, headers: { 'Content-Type': 'application/problem+json' } })))
    })
    const input = host.querySelector<HTMLInputElement>('#password')!
    expect(host.querySelector('label[for="password"]')?.textContent).toBe('Password')
    expect(input.type).toBe('password')
    expect(input.autocomplete).toBe('current-password')
    expect(input.maxLength).toBe(72)
    expect(input.required).toBe(true)
    expect(input.value).toBe('')
    expect(input.getAttribute('aria-describedby')).toBe('login-hint')
    expect(host.querySelector('#login-hint')?.textContent).toContain(DEMO_PASSWORD)
    input.value = 'rejected-password'
    input.dispatchEvent(new Event('input'))
    host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await settle()
    expect(input.value).toBe('')
    expect(input.getAttribute('aria-invalid')).toBe('true')
    expect(input.getAttribute('aria-describedby')).toBe('login-error')
    expect(host.querySelector('#login-error')?.getAttribute('role')).toBe('alert')
    expect(host.querySelector('#login-error')?.textContent).toContain('Email or password is incorrect')
    expect(host.querySelector('#login-error')?.textContent).not.toContain('\"type\"')
    expect(JSON.stringify({ ...localStorage })).not.toContain('rejected-password')
  })

  it('prefills mock credentials so the login form still opens the demo in one click', async () => {
    const host = await render(LoginPage, 'en')
    const input = host.querySelector<HTMLInputElement>('#password')!
    expect(input.value).toBe(DEMO_PASSWORD)
    host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await settle()
    expect(useAuthStore().isAuthenticated).toBe(true)
    expect(input.value).toBe('')
    expect(fetch).not.toHaveBeenCalled()
  })

  it('keeps the public demo credential prefilled after a failed mock login so retry is one click', async () => {
    const host = await render(LoginPage, 'en')
    const auth = useAuthStore()
    vi.spyOn(auth, 'login').mockImplementationOnce(async () => {
      auth.error = '로그인에 실패했습니다'
      return false
    })
    const form = host.querySelector('form')!
    const input = host.querySelector<HTMLInputElement>('#password')!
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await settle()
    expect(input.value).toBe(DEMO_PASSWORD)
    expect(host.querySelector('#login-error')?.textContent).toContain('Login failed')
    expect(JSON.stringify({ ...localStorage })).not.toContain(DEMO_PASSWORD)
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await settle()
    expect(auth.isAuthenticated).toBe(true)
    expect(input.value).toBe('')
    expect(fetch).not.toHaveBeenCalled()
  })

  it('offers the language selector on landing and login, where the nav is hidden', async () => {
    for (const page of [LandingPage, LoginPage]) {
      const host = await render(page, 'en')
      const select = host.querySelector<HTMLSelectElement>('select')!
      expect(host.querySelector(`label[for="${select.id}"]`)?.textContent).toBe('Display language')

      select.value = 'ko'
      select.dispatchEvent(new Event('change'))
      await settle()
      expect(useConfigStore().locale).toBe('ko')
      expect(localStorage.getItem('finlab_locale')).toBe('ko')
      expect(host.textContent).toContain('로그인')
      mounted?.unmount()
      mounted = null
    }
  })

  it('shows the bundled sample names in the current language, leaves other names as written and never changes storage', async () => {
    const loginDemo = async () => {
      expect(await useAuthStore().login(DEMO_EMAIL)).toBe(true)
    }

    const goalsEnHost = await render(GoalsPlansPage, 'en', loginDemoWithSampleNamedRecords)
    // 목표와 계획은 따로 불러오므로 바쁜 기기에서는 계획이 늦게 나온다
    await vi.waitFor(() => expect(visibleCopy(goalsEnHost)).toContain('Weekly'))
    const goalsEn = visibleCopy(goalsEnHost)
    expect([...goalsEnHost.querySelectorAll('h3')].map((el) => el.textContent)).toEqual(
      expect.arrayContaining(STORED_GOAL_NAMES)
    )
    expect(goalsEn).toContain('Weekly')
    expect(goalsEn).not.toContain('2045년 은퇴 자금')
    mounted?.unmount()

    const goalsKoHost = await render(GoalsPlansPage, 'ko', loginDemo)
    await vi.waitFor(() => expect(visibleCopy(goalsKoHost)).toContain('매주'))
    const goalsKo = visibleCopy(goalsKoHost)
    expect([...goalsKoHost.querySelectorAll('h3')].map((el) => el.textContent)).toEqual(
      expect.arrayContaining(['2045년 은퇴 자금', '내 집 마련'])
    )
    expect(goalsKo).toContain('매주')
    expect(goalsKo).not.toContain('Retirement 2045')
    mounted?.unmount()

    const ledgerEn = await render(TransactionsPage, 'en', loginDemo)
    await vi.waitFor(() => expect(ledgerEn.querySelector('.tx-type')).not.toBeNull())
    const ledger = visibleCopy(ledgerEn)
    expect(ledger).toContain('FinLab sample portfolio (2024)')
    expect(ledger).not.toContain(DEMO_PORTFOLIO_NAME)
    expect(ledgerEn.querySelector('.tx-type')?.textContent).toBe('BUY')
    expect(ledgerEn.querySelector('.tx-note')?.textContent).toBe('First AAPL buy')
    expect(ledgerEn.querySelector('.tx-date')?.textContent).toMatch(/Jan 2, 2024/)
    mounted?.unmount()

    const ledgerKo = await render(TransactionsPage, 'ko', loginDemo)
    await vi.waitFor(() => expect(ledgerKo.querySelector('.tx-type')).not.toBeNull())
    expect(visibleCopy(ledgerKo)).toContain(DEMO_PORTFOLIO_NAME)
    expect(ledgerKo.querySelector('.tx-type')?.textContent).toBe('매수')

    expect((await db.portfolios.toArray()).map((portfolio) => portfolio.name)).toEqual([DEMO_PORTFOLIO_NAME])
    expect((await db.goals.toArray()).map((goal) => goal.name)).toEqual(STORED_GOAL_NAMES)
    expect(missingKeys).toEqual([])
  })

  it('names every bundled API operation in the current language and falls back to the spec summary', async () => {
    const unknown = { summary: 'Delete everything', operationId: 'purgeAll', tags: ['Plans'] }
    const spec = { ...openapi, paths: { ...openapi.paths, '/admin/purge': { delete: unknown } } }
    const bundled = Object.values(openapi.paths).flatMap((methods) =>
      Object.values(methods as Record<string, { summary: string; operationId: string }>)
    )
    expect(bundled).toHaveLength(20)

    const host = await render(ApiPlaygroundPage, 'ko', async () => {
      vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(spec))))
    })
    const buttons = [...host.querySelectorAll<HTMLButtonElement>('button.endpoint')]
    expect(buttons).toHaveLength(21)
    const heading = () => host.querySelector('.details-header h2')?.textContent

    for (const [index, operation] of bundled.entries()) {
      buttons[index]!.click()
      await nextTick()
      const korean = (ko.playground.summaries as Record<string, string>)[operation.operationId]
      expect(korean).toMatch(HANGUL)
      expect(heading()).toBe(korean)
    }

    // 언어를 바꾸면 선택된 작업 이름도 바로 바뀐다
    i18n.global.locale.value = 'en'
    await nextTick()
    expect(heading()).toBe(en.playground.summaries.deletePlan)

    buttons[20]!.click()
    await nextTick()
    expect(heading()).toBe(unknown.summary)
    i18n.global.locale.value = 'ko'
    await nextTick()
    expect(heading()).toBe(unknown.summary)

    // 원본 OpenAPI 명세의 summary는 영어 원문 그대로다
    expect(bundled.map((operation) => operation.summary)).toEqual(
      bundled.map((operation) => (en.playground.summaries as Record<string, string>)[operation.operationId])
    )
    expect(missingKeys).toEqual([])
  })

  it('describes the bundled sample candles without inflating their size', async () => {
    for (const locale of ['en', 'ko'] as const) {
      const copy = visibleCopy(await render(LandingPage, locale))
      expect(copy).not.toMatch(/10k|10,000|1만/)
      expect(copy).toContain('AAPL')
      expect(copy).toContain('OHLCV')
      mounted?.unmount()
      mounted = null
    }
  })
})
