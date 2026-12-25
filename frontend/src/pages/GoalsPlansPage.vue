<template>
  <div class="page goals-plans-page">
    <TitleBlock :title="t('goals.title')" sheet="03 / 04">
      {{ t('goals.subtitle') }}
    </TitleBlock>

    <EmptySheet v-if="!authStore.isAuthenticated">
      {{ t('goals.pleaseLogin') }}
      <template #action>
        <router-link to="/login" class="btn btn--primary">{{ t('common.login') }}</router-link>
      </template>
    </EmptySheet>

    <EmptySheet v-else-if="!portfolioStore.currentPortfolio">
      {{ t('goals.noPortfolio') }}
      <template #action>
        <router-link to="/dashboard" class="btn btn--primary">{{ t('common.goToDashboard') }}</router-link>
      </template>
    </EmptySheet>

    <template v-else>
      <BudgetSummary v-if="isLoaded" :goals="goalPlanStore.goals" :plans="goalPlanStore.plans" />
      <div class="content-grid">
        <GoalsPanel :portfolio-id="portfolioStore.currentPortfolio.id" />
        <PlansPanel :portfolio-id="portfolioStore.currentPortfolio.id" />
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import BudgetSummary from '@/components/goals/BudgetSummary.vue'
import GoalsPanel from '@/components/goals/GoalsPanel.vue'
import PlansPanel from '@/components/goals/PlansPanel.vue'
import TitleBlock from '@/components/pad/TitleBlock.vue'
import EmptySheet from '@/components/pad/EmptySheet.vue'
import { useAuthStore } from '@/stores/authStore'
import { usePortfolioStore } from '@/stores/portfolioStore'
import { useGoalPlanStore } from '@/stores/goalPlanStore'
import { useToast } from '@/composables/useToast'
import { failureMessage } from '@/utils/localizedMessages'

const router = useRouter()
const { t } = useI18n()
const authStore = useAuthStore()
const portfolioStore = usePortfolioStore()
const goalPlanStore = useGoalPlanStore()
const toast = useToast()
const isLoaded = ref(false)

async function ensurePortfolio() {
  if (!authStore.isAuthenticated) {
    router.push({ path: '/login', query: { redirect: router.currentRoute.value.fullPath } })
    return false
  }
  // 새로고침으로 직접 진입한 경우 포트폴리오를 먼저 불러온다 (대시보드로 튕기지 않도록)
  if (!portfolioStore.currentPortfolio) {
    await portfolioStore.fetchPortfolios()
  }
  // A failed request can expire the session and already navigate to login.
  if (!authStore.isAuthenticated) return false
  if (!portfolioStore.currentPortfolio) {
    router.push('/dashboard')
    return false
  }
  return true
}

async function loadData() {
  if (!(await ensurePortfolio())) return
  const portfolioId = portfolioStore.currentPortfolio!.id
  await Promise.all([
    goalPlanStore.fetchGoals(portfolioId),
    goalPlanStore.fetchPlans(portfolioId)
  ])
  if (goalPlanStore.error) {
    toast.error(failureMessage('goals.loadFailed', goalPlanStore.error))
    return
  }
  isLoaded.value = true
}

onMounted(loadData)
</script>

<style scoped>
.content-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-8);
  align-items: start;
}

.content-grid > .panel + .panel {
  margin-top: 0;
}

@media (max-width: 1000px) {
  .content-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
