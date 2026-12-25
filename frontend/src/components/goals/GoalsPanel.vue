<!--
  GoalsPanel: savings targets with their pace. Savings are added in the row; everything else is edited in place.
-->
<template>
  <section class="panel" aria-labelledby="goals-heading">
    <div class="block-head">
      <div>
        <h2 id="goals-heading">{{ t('goals.goalsHeading') }}</h2>
        <p>{{ t('goals.goalsBody') }}</p>
      </div>
      <button
        id="goal-add"
        type="button"
        class="btn btn--sm"
        :aria-expanded="open?.mode === 'create'"
        aria-controls="goal-form"
        @click="open?.mode === 'create' ? close() : (open = { mode: 'create' })"
      >
        <component :is="open?.mode === 'create' ? X : Plus" aria-hidden="true" />
        {{ open?.mode === 'create' ? t('common.cancel') : t('goals.addGoal') }}
      </button>
    </div>

    <GoalForm v-if="open?.mode === 'create'" class="new-record" :saving="saving" @save="create" @cancel="close" />

    <LoadingSpinner v-if="store.isLoadingGoals" :message="t('goals.loadingGoals')" />
    <EmptySheet v-else-if="store.goals.length === 0" compact>{{ t('goals.noGoals') }}</EmptySheet>
    <ul v-else class="record-list">
      <li v-for="goal in goals" :id="`goal-${goal.id}`" :key="goal.id" :class="{ 'just-saved': justSaved === goal.id }">
        <GoalForm v-if="isOpen('edit', goal.id)" :goal="goal" :saving="saving" @save="(values) => update(goal.id, values)" @cancel="close" />
        <template v-else>
          <div class="record-title">
            <h3>{{ goal.name }}</h3>
            <span v-if="justSaved === goal.id" class="saved-chip">{{ t('goals.justSaved') }}</span>
            <span class="pct fig">{{ formatNumber(progressOf(goal), locale, 0) }}%</span>
          </div>
          <div
            class="progress"
            role="progressbar"
            :aria-valuenow="Math.round(progressOf(goal))"
            aria-valuemin="0"
            aria-valuemax="100"
            :aria-label="t('goals.progressLabel', { name: goal.name })"
          >
            <span class="progress-fill" :style="{ width: `${progressOf(goal)}%` }"></span>
          </div>
          <p class="record-figures">
            <i18n-t scope="global" keypath="goals.savedOf">
              <template #saved><strong class="fig">{{ formatUsd(goal.currentAmount, locale) }}</strong></template>
              <template #target><span class="fig">{{ formatUsd(goal.targetAmount, locale) }}</span></template>
              <template #date>{{ formatSessionDay(storedDay(goal.targetDate), locale) }}</template>
            </i18n-t>
          </p>
          <p v-if="locale === 'ko'" class="record-note">{{ t('goals.savedOfWon', { saved: formatWon(goal.currentAmount), target: formatWon(goal.targetAmount) }) }}</p>
          <p class="record-note" :class="{ loss: paceOf(goal).status === 'overdue' }">{{ paceText(goal) }}</p>

          <form v-if="isOpen('savings', goal.id)" class="savings" @submit.prevent="addSavings(goal)">
            <MoneyField :id="`goal-savings-${goal.id}`" v-model="savings" :label="t('goals.savingsAmount')" required />
            <button type="submit" class="btn btn--primary" :disabled="saving">{{ t('goals.savingsSave') }}</button>
            <button type="button" class="btn btn--quiet" @click="close">{{ t('common.cancel') }}</button>
          </form>
          <ConfirmStrip
            v-else-if="isOpen('delete', goal.id)"
            class="record-confirm"
            :message="t('goals.confirmDeleteGoal', { name: goal.name })"
            :busy="saving"
            @confirm="remove(goal.id)"
            @cancel="close"
          />
          <div v-else class="record-actions">
            <button v-if="paceOf(goal).status !== 'reached'" type="button" class="btn btn--sm" @click="openSavings(goal.id)">
              <Plus aria-hidden="true" />{{ t('goals.addSavings') }}
            </button>
            <button :id="`goal-edit-${goal.id}`" type="button" class="btn btn--sm btn--quiet" :aria-label="t('goals.editGoal', { name: goal.name })" @click="open = { mode: 'edit', id: goal.id }">
              <Pencil aria-hidden="true" />{{ t('common.edit') }}
            </button>
            <button type="button" class="btn btn--sm btn--quiet" :aria-label="t('goals.deleteGoal', { name: goal.name })" @click="open = { mode: 'delete', id: goal.id }">
              <Trash2 aria-hidden="true" />{{ t('common.delete') }}
            </button>
          </div>
        </template>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import Decimal from 'decimal.js'
import { Pencil, Plus, Trash2, X } from 'lucide-vue-next'
import ConfirmStrip from '@/components/common/ConfirmStrip.vue'
import MoneyField from '@/components/common/MoneyField.vue'
import LoadingSpinner from '@/components/common/LoadingSpinner.vue'
import EmptySheet from '@/components/pad/EmptySheet.vue'
import GoalForm from './GoalForm.vue'
import { useGoalPace } from '@/composables/useGoalPace'
import { useRecordPanel } from '@/composables/useRecordPanel'
import type { GoalResponse, UpdateGoalRequest } from '@/services/api/schemas'
import { useGoalPlanStore } from '@/stores/goalPlanStore'
import { formatWon } from '@/utils/exampleRate'
import { displaySampleText } from '@/utils/sampleText'
import { formatNumber, formatSessionDay, formatUsd } from '@/utils/localeFormat'
import { storedDay } from '@/utils/planSchedule'

const props = defineProps<{ portfolioId: number }>()

const { t, locale } = useI18n()
const store = useGoalPlanStore()
const { open, saving, justSaved, isOpen, close, run } = useRecordPanel('goal')
const { paceOf, paceText } = useGoalPace()
/** 새로 만든 목표부터 보여 준다: 저장한 뒤 화면 아래에서 찾지 않게 한다 */
const goals = computed(() =>
  store.goals.toSorted((a, b) => b.id - a.id).map((goal) => ({ ...goal, name: displaySampleText(goal.name, locale.value) }))
)
const savings = ref<number | ''>('')

// 목표 달성률 (0-100%)
const progressOf = ({ currentAmount, targetAmount }: GoalResponse) =>
  targetAmount > 0 ? Math.min(100, Math.max(0, (currentAmount / targetAmount) * 100)) : 0

const saved = (savedId: () => number | undefined) => ({ done: t('goals.goalSaved'), failedKey: 'goals.goalSaveFailed', savedId })

const create = (values: UpdateGoalRequest) =>
  run(() => store.createGoal({ ...values, portfolioId: props.portfolioId }), saved(() => goals.value[0]?.id))

const update = (id: number, values: UpdateGoalRequest) => run(() => store.updateGoal(id, values), saved(() => id))

async function openSavings(id: number) {
  savings.value = ''
  open.value = { mode: 'savings', id }
  await nextTick()
  document.getElementById(`goal-savings-${id}`)?.focus()
}

function addSavings(goal: GoalResponse) {
  if (!savings.value) return
  const currentAmount = new Decimal(goal.currentAmount).plus(savings.value).toNumber()
  // 화면에서 번역한 예시 이름이 저장된 이름을 바꾸지 않게 원래 기록의 이름을 보낸다
  const { name, targetAmount, targetDate } = store.goals.find(({ id }) => id === goal.id) ?? goal
  return update(goal.id, { name, targetAmount, targetDate: new Date(targetDate).toISOString(), currentAmount })
}

const remove = (id: number) =>
  run(() => store.deleteGoal(id), { done: t('goals.goalDeleted'), failedKey: 'goals.goalDeleteFailed', removed: true })
</script>

<style scoped>
.pct {
  font-size: var(--text-lg);
  font-weight: 600;
}

.progress {
  position: relative;
  height: 12px;
  margin-bottom: var(--space-3);
  border: 1.5px solid var(--rule-strong);
  /* unfilled part keeps the pad's grid */
  background-image: repeating-linear-gradient(90deg, transparent 0 9px, var(--rule) 9px 10px);
}

.progress-fill {
  position: absolute;
  inset: 0 auto 0 0;
  background: repeating-linear-gradient(-45deg, var(--ink) 0 2px, transparent 2px 5px);
}

.savings {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: var(--space-2);
  margin-top: var(--space-3);
}

.savings .field {
  flex: 1 1 10rem;
}
</style>
