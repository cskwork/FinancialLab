import { describe, it, beforeEach, afterEach, expect, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { preferredLocale, useConfigStore } from './configStore'

describe('configStore', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('restores a stored live mode in regular builds', () => {
    vi.stubEnv('VITE_DEMO_ONLY', '')
    localStorage.setItem('finlab_backend_mode', 'live')

    const store = useConfigStore()
    store.restore()

    expect(store.isDemoOnly).toBe(false)
    expect(store.backendMode).toBe('live')
  })

  it('keeps mock mode in the demo-only build even when live was stored', () => {
    vi.stubEnv('VITE_DEMO_ONLY', 'true')
    localStorage.setItem('finlab_backend_mode', 'live')

    const store = useConfigStore()
    store.restore()

    expect(store.isDemoOnly).toBe(true)
    expect(store.isMockMode).toBe(true)
  })

  it('ignores switching to live in the demo-only build', () => {
    vi.stubEnv('VITE_DEMO_ONLY', 'true')

    const store = useConfigStore()
    store.setBackendMode('live')

    expect(store.backendMode).toBe('mock')
  })

  it('defaults live connections to the documented local backend and preserves explicit overrides', () => {
    const store = useConfigStore()
    expect(store.backendUrl).toBe('http://localhost:8080')
    localStorage.setItem('finlab_backend_url', 'https://example.test')
    store.restore()
    expect(store.backendUrl).toBe('https://example.test')
  })

  it('starts in the first language of the browser that the app speaks', () => {
    expect(preferredLocale(['ko-KR', 'ko', 'en-US'])).toBe('ko')
    expect(preferredLocale(['en-GB', 'ko'])).toBe('en')
    expect(preferredLocale(['ja', 'ko'])).toBe('ko')
    expect(preferredLocale(['fr'])).toBe('en')
    expect(preferredLocale([])).toBe('en')
  })

  it('uses the browser language until the visitor picks one', () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['ko-KR'])
    setActivePinia(createPinia())
    const store = useConfigStore()
    store.restore()
    expect(store.locale).toBe('ko')
    localStorage.setItem('finlab_locale', 'en')
    store.restore()
    expect(store.locale).toBe('en')
    vi.restoreAllMocks()
  })

  it('defaults to English locale when no stored locale exists', () => {
    const store = useConfigStore()
    store.restore()
    expect(store.locale).toBe('en')
  })

  it('restores stored Korean locale correctly', () => {
    localStorage.setItem('finlab_locale', 'ko')
    const store = useConfigStore()
    store.restore()
    expect(store.locale).toBe('ko')
  })
})
