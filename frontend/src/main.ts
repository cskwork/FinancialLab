import { logger } from './utils/logger'

// 브라우저 확장 프로그램 충돌 방지
if (typeof window !== 'undefined') {
  // 잠재적 충돌 변수 보호
  const protectedVars = ['Sft', 'hook', 'overrideMethod']
  protectedVars.forEach(varName => {
    if (typeof (window as any)[varName] !== 'undefined') {
      logger.warn(`Potential browser extension conflict detected with variable: ${varName}`)
    }
  })
}

import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { watch } from 'vue'
import '@fontsource/barlow-condensed/500.css'
import '@fontsource/barlow-condensed/600.css'
import '@fontsource/barlow-condensed/700.css'
import '@fontsource/azeret-mono/400.css'
import '@fontsource/azeret-mono/600.css'
import './styles/tokens.css'
import './styles/global.css'
import App from './App.vue'
import router, { applyRouteTitle } from './app/router'
import i18n from './i18n'
import { initializeSeedData } from './utils/seedLoader'
import { useAuthStore } from './stores/authStore'
import { useConfigStore } from './stores/configStore'

// 시작 단계 화면: Vue 마운트 전에 #app에 직접 그린다.
// innerHTML 대신 DOM 노드와 textContent로 만들어 번역 문구가 마크업으로 해석되지 않게 하고,
// 인라인 style 속성 없이 .startup-screen 클래스로 꾸며 CSP style-src 'self'를 지킨다.
// 문구는 복원된 언어 설정(기본 영어)을 따른다
function renderStartupScreen(screen: HTMLElement) {
  document.documentElement.lang = i18n.global.locale.value
  const root = document.getElementById('app')
  root?.replaceChildren(screen)
  return root
}

function createElement<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string>,
  text?: string
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag)
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value)
  if (text !== undefined) el.textContent = text
  return el
}

function showStartupLoading() {
  const screen = createElement('main', { class: 'page startup-screen startup-loading', role: 'status', 'aria-live': 'polite' })
  screen.append(createElement('p', {}, i18n.global.t('startup.loading')))
  renderStartupScreen(screen)
}

// 브라우저 저장소를 열지 못하면 앱을 시작하지 않고 기존 기록을 건드리지 않은 채 재시도를 안내한다
function showStartupError() {
  const screen = createElement('main', { class: 'page startup-screen startup-error', role: 'alert', 'aria-labelledby': 'startup-title' })
  const retry = createElement('button', { type: 'button', class: 'btn btn--primary', id: 'startup-retry' }, i18n.global.t('startup.retry'))
  retry.addEventListener('click', () => window.location.reload())
  screen.append(
    createElement('h1', { id: 'startup-title' }, i18n.global.t('startup.errorTitle')),
    createElement('p', {}, i18n.global.t('startup.errorBody')),
    retry
  )
  renderStartupScreen(screen)
}

async function bootstrap() {
  const app = createApp(App)

  // Pinia 등록 (상태 관리)
  const pinia = createPinia()
  app.use(pinia)

  // 전역 스토어 상태 복원
  const authStore = useAuthStore()
  const configStore = useConfigStore()
  try {
    authStore.restoreSession()
    configStore.restore()
  } catch {
    // 세션 복원만 실패했다면 저장된 언어로라도 오류를 안내한다
    try {
      configStore.restore()
    } catch {
      // 저장소 자체를 읽을 수 없으면 기본 언어(영어)
    }
    i18n.global.locale.value = configStore.locale
    showStartupError()
    return
  }

  // 시작 화면부터 저장된 언어로 그린다
  i18n.global.locale.value = configStore.locale

  // 데이터베이스 초기화 및 seed 데이터 로드: 라우터 첫 내비게이션과 대시보드 조회보다 먼저 끝나야 한다
  showStartupLoading()
  try {
    await initializeSeedData(configStore.locale)
  } catch (error) {
    logger.error('Failed to initialize seed data', error)
    showStartupError()
    return
  }

  // Vue Router 등록
  app.use(router)

  // i18n 등록
  app.use(i18n)

  // i18n과 configStore의 locale 동기화
  document.documentElement.lang = configStore.locale

  // configStore의 locale 변경을 감시하여 i18n, 문서 언어, 페이지 제목과 동기화
  watch(() => configStore.locale, (newLocale) => {
    i18n.global.locale.value = newLocale
    document.documentElement.lang = newLocale
    applyRouteTitle(router.currentRoute.value)
  })

  app.mount('#app')
}

void bootstrap()
