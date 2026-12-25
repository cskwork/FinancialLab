<!--
  GoalForm: one form for a new goal and for editing a saved one.
-->
<template>
  <form id="goal-form" class="pad-form" @submit.prevent="submit">
    <div class="field span-2">
      <label for="goal-name">{{ t('goals.goalName') }}</label>
      <input id="goal-name" v-model.trim="form.name" type="text" maxlength="100" required autocomplete="off" :placeholder="t('goals.goalNamePlaceholder')" />
    </div>
    <div class="field">
      <label for="goal-target">{{ t('goals.targetAmountUsd') }}</label>
      <input id="goal-target" v-model.number="form.targetAmount" type="number" inputmode="decimal" min="0.0001" step="0.0001" required />
    </div>
    <div class="field">
      <label for="goal-current">{{ t('goals.savedSoFarUsd') }}</label>
      <input id="goal-current" v-model.number="form.currentAmount" type="number" inputmode="decimal" min="0" step="0.0001" />
    </div>
    <div class="field">
      <label for="goal-date">{{ t('goals.targetDate') }}</label>
      <input id="goal-date" v-model="form.targetDate" type="date" required />
    </div>
    <p class="form-preview span-2" aria-live="polite">{{ preview }}</p>
    <div class="form-actions span-2">
      <button type="submit" class="btn btn--primary" :disabled="saving">{{ saving ? t('common.saving') : t('goals.saveGoal') }}</button>
      <button type="button" class="btn btn--quiet" @click="emit('cancel')">{{ t('common.cancel') }}</button>
    </div>
  </form>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { GoalResponse, UpdateGoalRequest } from '@/services/api/schemas'
import { toDateInputValue } from '@/utils/dateInput'
import { storedDay } from '@/utils/planSchedule'
import { useGoalPace } from '@/composables/useGoalPace'

const props = defineProps<{ goal?: GoalResponse; saving: boolean }>()
const emit = defineEmits<{ save: [values: UpdateGoalRequest]; cancel: [] }>()

const { t } = useI18n()
const { paceText } = useGoalPace()

function nextYear() {
  const date = new Date()
  date.setFullYear(date.getFullYear() + 1)
  return toDateInputValue(date)
}

const form = ref({
  name: props.goal?.name ?? '',
  targetAmount: (props.goal?.targetAmount ?? 10000) as number | '',
  currentAmount: (props.goal?.currentAmount ?? 0) as number | '',
  targetDate: props.goal ? storedDay(props.goal.targetDate) : nextYear()
})

const values = computed<UpdateGoalRequest | null>(() => {
  const { name, targetAmount, currentAmount, targetDate } = form.value
  if (!targetAmount || !targetDate) return null
  return { name, targetAmount, currentAmount: currentAmount || 0, targetDate: new Date(targetDate).toISOString() }
})

const preview = computed(() => (values.value ? paceText(values.value) : ''))

function submit() {
  if (values.value && !props.saving) emit('save', values.value)
}

onMounted(() => document.getElementById('goal-name')?.focus())
</script>
