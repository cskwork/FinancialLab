/** API 플레이그라운드의 세션: 데모 계정으로 시작하거나, login 작업의 응답을 앱 전체의 세션으로 이어 쓴다. */

import { computed, ref } from 'vue'
import { LoginResponseSchema } from '@/services/api/schemas'
import { useAnalyticsStore } from '@/stores/analyticsStore'
import { useAuthStore } from '@/stores/authStore'
import { useGoalPlanStore } from '@/stores/goalPlanStore'
import { usePortfolioStore } from '@/stores/portfolioStore'
import { useTransactionStore } from '@/stores/transactionStore'
import { DEMO_EMAIL } from '@/utils/seedLoader'

export function usePlaygroundSession() {
  const authStore = useAuthStore()
  const portfolioStore = usePortfolioStore()
  const isStarting = ref(false)

  const session = computed(() =>
    authStore.token && authStore.currentUserId ? { userId: authStore.currentUserId, token: authStore.token } : null
  )

  async function startDemo(): Promise<boolean> {
    if (isStarting.value) return false
    isStarting.value = true
    try {
      if (!(await authStore.login(DEMO_EMAIL))) return false
      await portfolioStore.fetchPortfolios()
      return true
    } finally {
      isStarting.value = false
    }
  }

  /** login 응답을 받아들인다. 다른 사용자로 바뀌면 이전 사용자의 화면 데이터를 비운다. */
  async function adopt(body: unknown) {
    const parsed = LoginResponseSchema.safeParse(body)
    if (!parsed.success) return
    if (parsed.data.userId !== authStore.currentUserId) {
      portfolioStore.reset()
      useTransactionStore().reset()
      useGoalPlanStore().reset()
      useAnalyticsStore().reset()
    }
    authStore.startSession(parsed.data)
    await portfolioStore.fetchPortfolios()
  }

  return { session, isStarting, startDemo, adopt }
}
