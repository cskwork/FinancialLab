import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, nextTick, type App } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import i18n from '@/i18n'
import { db } from '@/services/db/schema'
import { transactionRepository } from '@/services/db/repositories'
import { useAuthStore } from '@/stores/authStore'
import { usePortfolioStore } from '@/stores/portfolioStore'
import PortfolioManager from './PortfolioManager.vue'

let app: App
let host: HTMLElement
let changes = 0

async function settle() {
  for (let i = 0; i < 6; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0))
    await nextTick()
  }
}

const button = (name: string) =>
  [...host.querySelectorAll('button')].find((el) => (el.getAttribute('aria-label') ?? el.textContent)?.trim() === name)!

async function type(selector: string, value: string) {
  const input = host.querySelector<HTMLInputElement>(selector)!
  input.value = value
  input.dispatchEvent(new Event('input'))
  await nextTick()
  input.closest('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
}

beforeEach(async () => {
  localStorage.clear()
  await Promise.all([db.users.clear(), db.portfolios.clear(), db.transactions.clear()])
  const pinia = createPinia()
  setActivePinia(pinia)
  i18n.global.locale.value = 'en'
  await useAuthStore().login('visitor@example.test', 'x')
  await usePortfolioStore().createPortfolio('First', 'USD')
  changes = 0
  host = document.createElement('div')
  document.body.appendChild(host)
  app = createApp(PortfolioManager, { onChange: () => (changes += 1) })
  app.use(pinia).use(i18n).mount(host)
  button('Manage').click()
  await settle()
})

afterEach(() => {
  app.unmount()
  host.remove()
})

describe('PortfolioManager', () => {
  it('creates one portfolio for a double submit, selects it and remembers the choice', async () => {
    void type('#portfolio-new', '  Second  ')
    await nextTick()
    host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await settle()
    const store = usePortfolioStore()
    expect(store.portfolios.map((p) => p.name)).toEqual(['First', 'Second'])
    expect(store.currentPortfolio?.name).toBe('Second')
    expect(localStorage.getItem('selected_portfolio_id')).toBe(String(store.currentPortfolio?.id))
    expect(changes).toBe(1)
  })

  it('refuses blank and already used names with a reason', async () => {
    await type('#portfolio-new', '   ')
    await settle()
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('Enter a portfolio name')
    await type('#portfolio-new', 'first')
    await settle()
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('already uses this name')
    expect(usePortfolioStore().portfolios).toHaveLength(1)
  })

  it('renames without losing the selection', async () => {
    button('Rename First').click()
    await settle()
    const id = usePortfolioStore().currentPortfolio!.id
    await type(`#portfolio-${id}`, 'Renamed')
    await settle()
    expect(usePortfolioStore().currentPortfolio).toMatchObject({ id, name: 'Renamed' })
  })

  it('deletes only after a second confirmation, together with its transactions', async () => {
    const store = usePortfolioStore()
    await store.createPortfolio('Keep', 'USD')
    const doomed = store.currentPortfolio!.id
    await transactionRepository.create({ portfolioId: doomed, type: 'DEPOSIT', fee: 0, timestamp: new Date() })
    await settle()
    button('Delete First').click()
    await settle()
    expect(store.portfolios).toHaveLength(2)
    button('Delete portfolio').click()
    await settle()
    await vi.waitFor(() => expect(changes).toBe(1))
    expect(store.portfolios.map((p) => p.name)).toEqual(['Keep'])
    expect(store.currentPortfolio?.name).toBe('Keep')
    expect(await db.transactions.count()).toBe(0)
  })
})
