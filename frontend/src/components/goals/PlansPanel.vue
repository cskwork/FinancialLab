<!--
  PlansPanel: recurring buys the visitor intends to make, with the next buy day and a link to test each one.
-->
<template>
  <section class="panel" aria-labelledby="plans-heading">
    <div class="block-head">
      <div>
        <h2 id="plans-heading">{{ t('goals.plansHeading') }}</h2>
        <p>{{ t('goals.plansBody') }}</p>
      </div>
      <button
        id="plan-add"
        type="button"
        class="btn btn--sm"
        :aria-expanded="open?.mode === 'create'"
        aria-controls="plan-form"
        @click="open?.mode === 'create' ? close() : (open = { mode: 'create' })"
      >
        <component :is="open?.mode === 'create' ? X : Plus" aria-hidden="true" />
        {{ open?.mode === 'create' ? t('common.cancel') : t('goals.addPlan') }}
      </button>
    </div>

    <!-- 매달 넣은 결과가 궁금해서 이 화면에 온 사람을 계산 화면으로 보낸다 -->
    <p class="what-if">
      {{ t('goals.whatIf') }}
      <router-link to="/backtest" class="plan-link"><FlaskConical aria-hidden="true" />{{ t('goals.whatIfLink') }}</router-link>
    </p>

    <PlanForm v-if="open?.mode === 'create'" class="new-record" :symbols="pricedSymbols ?? []" :saving="saving" @save="create" @cancel="close" />

    <LoadingSpinner v-if="store.isLoadingPlans" :message="t('goals.loadingPlans')" />
    <EmptySheet v-else-if="store.plans.length === 0" compact>{{ t('goals.noPlans') }}</EmptySheet>
    <ul v-else class="record-list">
      <li v-for="plan in plans" :id="`plan-${plan.id}`" :key="plan.id" :class="{ 'just-saved': justSaved === plan.id }">
        <PlanForm
          v-if="isOpen('edit', plan.id)"
          :plan="plan"
          :symbols="pricedSymbols ?? []"
          :saving="saving"
          @save="(values) => update(plan.id, values)"
          @cancel="close"
        />
        <template v-else>
          <div class="record-title">
            <h3>{{ plan.symbol }}</h3>
            <span v-if="justSaved === plan.id" class="saved-chip">{{ t('goals.justSaved') }}</span>
            <span class="status" :class="{ paused: !nextBuy(plan) }">{{ statusText(plan) }}</span>
          </div>
          <p class="record-figures">
            <i18n-t scope="global" keypath="goals.planAmount">
              <template #amount><strong class="fig">{{ formatUsd(plan.amountPerInterval, locale) }}</strong></template>
              <template #interval>{{ plan.interval === 'WEEKLY' ? t('goals.weekly') : t('goals.monthly') }}</template>
            </i18n-t>
            <span v-if="plan.interval === 'WEEKLY'" class="muted">{{ t('goals.monthlyEquivalent', { amount: formatUsd(monthlyAmount(plan), locale) }) }}</span>
          </p>
          <p class="record-note">
            <template v-if="nextBuy(plan)">{{ t('goals.nextBuy', { date: formatSessionDay(nextBuy(plan)!, locale) }) }}</template>
            {{ duration(plan) }}
          </p>
          <p v-if="pricedSymbols" class="record-note">
            <router-link v-if="pricedSymbols.includes(plan.symbol)" :to="backtestLink(plan)" class="plan-link">
              <FlaskConical aria-hidden="true" />{{ t('goals.backtestPlan') }}
            </router-link>
            <template v-else>{{ t('goals.noSamplePrices', { symbol: plan.symbol }) }}</template>
          </p>

          <ConfirmStrip
            v-if="isOpen('delete', plan.id)"
            class="record-confirm"
            :message="t('goals.confirmDeletePlan', { symbol: plan.symbol })"
            :busy="saving"
            @confirm="remove(plan.id)"
            @cancel="close"
          />
          <div v-else class="record-actions">
            <button v-if="!isOver(plan)" type="button" class="btn btn--sm" :disabled="saving" @click="toggle(plan)">
              <component :is="plan.isActive ? Pause : Play" aria-hidden="true" />{{ plan.isActive ? t('goals.pause') : t('goals.resume') }}
            </button>
            <button :id="`plan-edit-${plan.id}`" type="button" class="btn btn--sm btn--quiet" :aria-label="t('goals.editPlan', { symbol: plan.symbol })" @click="open = { mode: 'edit', id: plan.id }">
              <Pencil aria-hidden="true" />{{ t('common.edit') }}
            </button>
            <button type="button" class="btn btn--sm btn--quiet" :aria-label="t('goals.deletePlan', { symbol: plan.symbol })" @click="open = { mode: 'delete', id: plan.id }">
              <Trash2 aria-hidden="true" />{{ t('common.delete') }}
            </button>
          </div>
        </template>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { FlaskConical, Pause, Pencil, Play, Plus, Trash2, X } from 'lucide-vue-next'
import ConfirmStrip from '@/components/common/ConfirmStrip.vue'
import LoadingSpinner from '@/components/common/LoadingSpinner.vue'
import EmptySheet from '@/components/pad/EmptySheet.vue'
import PlanForm from './PlanForm.vue'
import { useRecordPanel } from '@/composables/useRecordPanel'
import type { PlanResponse, UpdatePlanRequest } from '@/services/api/schemas'
import { candleRepository } from '@/services/db/repositories'
import { useGoalPlanStore } from '@/stores/goalPlanStore'
import { toDateInputValue } from '@/utils/dateInput'
import { formatSessionDay, formatUsd } from '@/utils/localeFormat'
import { logger } from '@/utils/logger'
import { monthlyAmount, nextBuyDay, storedDay } from '@/utils/planSchedule'

const props = defineProps<{ portfolioId: number }>()

const { t, locale } = useI18n()
const store = useGoalPlanStore()
const { open, saving, justSaved, isOpen, close, run } = useRecordPanel('plan')
const today = toDateInputValue()
/** 새로 만든 계획부터 보여 준다 */
const plans = computed(() => store.plans.toSorted((a, b) => b.id - a.id))

// 샘플 시세가 있는 심볼. 조회 전이나 실패 시에는 null이며 백테스트 링크를 표시하지 않는다.
const pricedSymbols = ref<string[] | null>(null)

const nextBuy = (plan: PlanResponse) => nextBuyDay(plan, today)
/** 켜 놓아도 더 살 날이 없는 계획 */
const isOver = (plan: PlanResponse) => nextBuyDay({ ...plan, isActive: true }, today) === null

function statusText(plan: PlanResponse) {
  if (isOver(plan)) return t('goals.ended')
  return plan.isActive ? t('goals.active') : t('goals.paused')
}

function duration(plan: PlanResponse) {
  const start = formatSessionDay(storedDay(plan.startDate), locale.value)
  return plan.endDate
    ? t('goals.durationRange', { start, end: formatSessionDay(storedDay(plan.endDate), locale.value) })
    : t('goals.durationOpen', { start })
}

function backtestLink(plan: PlanResponse) {
  return { path: '/backtest', query: { symbol: plan.symbol, interval: plan.interval, dca: String(plan.amountPerInterval) } }
}

const saved = (savedId: () => number | undefined) => ({ done: t('goals.planSaved'), failedKey: 'goals.planSaveFailed', savedId })

const create = (values: UpdatePlanRequest) =>
  run(() => store.createPlan({ ...values, portfolioId: props.portfolioId }), saved(() => plans.value[0]?.id))

const update = (id: number, values: UpdatePlanRequest) => run(() => store.updatePlan(id, values), saved(() => id))

function toggle(plan: PlanResponse) {
  const { symbol, amountPerInterval, interval, startDate, endDate, isActive } = plan
  return run(
    () => store.updatePlan(plan.id, { symbol, amountPerInterval, interval, startDate, endDate, isActive: !isActive }),
    { done: t(isActive ? 'goals.planPaused' : 'goals.planResumed', { symbol }), failedKey: 'goals.planSaveFailed' }
  )
}

const remove = (id: number) =>
  run(() => store.deletePlan(id), { done: t('goals.planDeleted'), failedKey: 'goals.planDeleteFailed', removed: true })

onMounted(async () => {
  try {
    pricedSymbols.value = await candleRepository.listSymbols()
  } catch (error) {
    logger.warn('Failed to list sample symbols', { error: String(error) })
  }
})
</script>

<style scoped>
.what-if {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0 var(--space-3);
  margin: 0 0 var(--space-5);
  color: var(--ink-2);
}

.status {
  font-family: var(--font-label);
  font-weight: 700;
  font-size: var(--text-xs);
  letter-spacing: var(--tracking-label);
  padding: 1px 6px;
  border: 1px solid currentColor;
}

.status.paused {
  color: var(--ink-3);
}

.record-figures .muted {
  margin-left: var(--space-2);
}

.plan-link {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  min-height: 44px;
  font-weight: 600;
}

.plan-link svg {
  width: 18px;
  height: 18px;
}
</style>
