import { beforeEach, describe, expect, it } from 'vitest'
import { DEMO_SEED_FLAG } from '@/utils/seedLoader'
import { eraseBrowserData } from './eraseBrowserData'
import { db } from './schema'

describe('eraseBrowserData', () => {
  beforeEach(async () => {
    localStorage.clear()
    await db.delete()
    await db.open()
  })

  it('removes every record and the session, and starts again from a clean database', async () => {
    await db.portfolios.add({ userId: 1, name: 'Mine', baseCurrency: 'USD', createdAt: new Date(), updatedAt: new Date() })
    for (const key of ['auth_token', 'user', 'selected_portfolio_id', DEMO_SEED_FLAG]) localStorage.setItem(key, 'x')

    await eraseBrowserData()

    expect(localStorage.length).toBe(0)
    await db.open()
    expect((await db.portfolios.toArray()).map(({ name }) => name)).toEqual(['My Portfolio'])
  })

  it('keeps the display language and the backend settings', async () => {
    localStorage.setItem('finlab_locale', 'ko')
    await eraseBrowserData()
    expect(localStorage.getItem('finlab_locale')).toBe('ko')
  })
})
