<!--
  PlanForm: one form for a new recurring plan and for editing a saved one.
-->
<template>
  <form id="plan-form" class="pad-form" @submit.prevent="submit">
    <div class="field">
      <label for="plan-symbol">{{ t('goals.symbol') }}</label>
      <input
        id="plan-symbol" v-model="form.symbol" type="text" maxlength="32" required placeholder="AAPL"
        autocapitalize="characters" autocomplete="off" list="plan-symbols"
      />
      <datalist id="plan-symbols">
        <option v-for="symbol in symbols" :key="symbol" :value="symbol"></option>
      </datalist>
    </div>
    <div class="field">
      <label for="plan-interval">{{ t('goals.interval') }}</label>
      <select id="plan-interval" v-model="form.interval" required>
        <option value="WEEKLY">{{ t('goals.weekly') }}</option>
        <option value="MONTHLY">{{ t('goals.monthly') }}</option>
      </select>
    </div>
    <MoneyField id="plan-amount" v-model="form.amountPerInterval" class="span-2" :label="t('goals.amountPerIntervalUsd')" required />
    <div class="field">
      <label for="plan-start">{{ t('goals.startDate') }}</label>
      <input id="plan-start" v-model="form.startDate" type="date" required />
    </div>
    <div class="field">
      <label for="plan-end">{{ t('goals.endDateOptional') }}</label>
      <input id="plan-end" v-model="form.endDate" type="date" :min="form.startDate" />
    </div>
    <label class="field field--check">
      <input v-model="form.isActive" type="checkbox" />
      {{ t('goals.activeCheckbox') }}
    </label>
    <div class="form-actions span-2">
      <button type="submit" class="btn btn--primary" :disabled="saving">{{ saving ? t('common.saving') : t('goals.savePlan') }}</button>
      <button type="button" class="btn btn--quiet" @click="emit('cancel')">{{ t('common.cancel') }}</button>
    </div>
  </form>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import MoneyField from '@/components/common/MoneyField.vue'
import type { PlanResponse, UpdatePlanRequest } from '@/services/api/schemas'
import { toDateInputValue } from '@/utils/dateInput'
import { storedDay } from '@/utils/planSchedule'
import { normalizeSymbol } from '@/utils/symbol'

const props = defineProps<{ plan?: PlanResponse; symbols: string[]; saving: boolean }>()
const emit = defineEmits<{ save: [values: UpdatePlanRequest]; cancel: [] }>()

const { t } = useI18n()

const form = ref({
  symbol: props.plan?.symbol ?? 'AAPL',
  amountPerInterval: (props.plan?.amountPerInterval ?? 500) as number | '',
  interval: props.plan?.interval ?? ('MONTHLY' as const),
  startDate: props.plan ? storedDay(props.plan.startDate) : toDateInputValue(),
  endDate: props.plan?.endDate ? storedDay(props.plan.endDate) : '',
  isActive: props.plan?.isActive ?? true
})

function submit() {
  const { symbol, amountPerInterval, interval, startDate, endDate, isActive } = form.value
  if (props.saving || !amountPerInterval || !startDate) return
  emit('save', {
    symbol: normalizeSymbol(symbol),
    amountPerInterval,
    interval,
    startDate: new Date(startDate).toISOString(),
    endDate: endDate ? new Date(endDate).toISOString() : undefined,
    isActive
  })
}

onMounted(() => document.getElementById('plan-symbol')?.focus())
</script>
