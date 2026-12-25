<!--
  BudgetSummary: does what the plans invest each month cover what the goals need each month?
-->
<template>
  <AnswerStrip
    :label="label"
    :value="hasBoth ? formatUsd(Math.abs(budget.difference), locale) : t('goals.budgetEmpty')"
    :plain="!hasBoth"
    :parts="parts"
  >
    {{ hasBoth ? t('goals.budgetExplained') : t('goals.budgetEmptyHint') }}
  </AnswerStrip>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import AnswerStrip from '@/components/pad/AnswerStrip.vue'
import type { GoalResponse, PlanResponse } from '@/services/api/schemas'
import { toDateInputValue } from '@/utils/dateInput'
import { formatUsd } from '@/utils/localeFormat'
import { monthlyBudget } from '@/utils/planSchedule'

const props = defineProps<{ goals: GoalResponse[]; plans: PlanResponse[] }>()
const { t, locale } = useI18n()

const budget = computed(() => monthlyBudget(props.goals, props.plans, toDateInputValue()))
const hasBoth = computed(() => budget.value.needed > 0 && budget.value.planned > 0)

const label = computed(() => {
  if (!hasBoth.value) return t('goals.budgetHeading')
  return t(budget.value.difference < 0 ? 'goals.budgetShort' : 'goals.budgetSpare')
})

const parts = computed(() => [
  { label: t('goals.budgetNeeded'), value: formatUsd(budget.value.needed, locale.value) },
  { label: t('goals.budgetPlanned'), value: formatUsd(budget.value.planned, locale.value) }
])
</script>
