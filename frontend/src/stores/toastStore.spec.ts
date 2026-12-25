import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useToastStore } from './toastStore'

describe('toast store', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('shows at most three messages and drops old notices before errors', () => {
    const store = useToastStore()
    store.addToast({ type: 'error', message: 'e', timeout: 0 })
    for (const message of ['a', 'b', 'c', 'd']) store.addToast({ type: 'success', message, timeout: 0 })
    expect(store.toasts.map(({ message }) => message)).toEqual(['e', 'c', 'd'])
  })
})
