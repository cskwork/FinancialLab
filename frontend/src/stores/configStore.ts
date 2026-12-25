/**
 * Config Store
 * 백엔드 모드 및 연결 정보 관리
 */

import { defineStore } from 'pinia'
import { ref, computed, watch } from 'vue'

const STORAGE_KEYS = {
  backendMode: 'finlab_backend_mode',
  backendUrl: 'finlab_backend_url',
  locale: 'finlab_locale'
} as const

export type BackendMode = 'mock' | 'live'
export type Locale = 'ko' | 'en'

/** 처음 온 방문자에게는 브라우저가 선호하는 언어를 보여 준다. 두 언어 모두 없으면 영어다. */
export function preferredLocale(languages: readonly string[]): Locale {
  const primary = languages.map((tag) => tag.toLowerCase().split('-')[0])
  return primary.find((tag): tag is Locale => tag === 'ko' || tag === 'en') ?? 'en'
}

export const useConfigStore = defineStore('config', () => {
  const backendMode = ref<BackendMode>('mock')
  const backendUrl = ref<string>('http://localhost:8080')
  const locale = ref<Locale>(preferredLocale(navigator.languages ?? [navigator.language])) // 고른 언어가 저장되어 있으면 restore가 바꾼다
  // 공개 데모 빌드(VITE_DEMO_ONLY=true): CSP가 원격 백엔드를 막으므로 저장된 Live 설정과 무관하게 Mock만 사용
  const isDemoOnly = import.meta.env.VITE_DEMO_ONLY === 'true'

  const isMockMode = computed(() => backendMode.value === 'mock')
  const isLiveMode = computed(() => backendMode.value === 'live')

  function setBackendMode(mode: BackendMode) {
    if (isDemoOnly && mode === 'live') return
    backendMode.value = mode
  }

  function setBackendUrl(url: string) {
    backendUrl.value = url
  }

  function setLocale(newLocale: Locale) {
    locale.value = newLocale
  }

  function restore() {
    const storedMode = localStorage.getItem(STORAGE_KEYS.backendMode) as BackendMode | null
    const storedUrl = localStorage.getItem(STORAGE_KEYS.backendUrl)
    const storedLocale = localStorage.getItem(STORAGE_KEYS.locale) as Locale | null

    if (storedMode === 'mock' || (storedMode === 'live' && !isDemoOnly)) {
      backendMode.value = storedMode
    }

    if (storedUrl) {
      backendUrl.value = storedUrl
    }

    if (storedLocale === 'ko' || storedLocale === 'en') {
      locale.value = storedLocale
    }
  }

  watch(backendMode, (mode) => {
    localStorage.setItem(STORAGE_KEYS.backendMode, mode)
  })

  watch(backendUrl, (url) => {
    localStorage.setItem(STORAGE_KEYS.backendUrl, url)
  })

  watch(locale, (newLocale) => {
    localStorage.setItem(STORAGE_KEYS.locale, newLocale)
  })

  return {
    backendMode,
    backendUrl,
    locale,
    isDemoOnly,
    isMockMode,
    isLiveMode,
    setBackendMode,
    setBackendUrl,
    setLocale,
    restore
  }
})
