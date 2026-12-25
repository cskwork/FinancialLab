<!--
  MoneyField: one amount, kept in US dollars. The unit stands inside the field.
  In Korean the amount can be written in won; it is converted at a fixed example rate and the other unit is shown below.
-->
<template>
  <div class="field money-field">
    <div class="money-head">
      <label :for="id">{{ label }}<slot name="help" /></label>
      <div v-if="locale === 'ko'" class="unit" role="group" :aria-label="t('money.unit')">
        <button type="button" :aria-pressed="won" @click="setUnit('KRW')">{{ t('money.won') }}</button>
        <button type="button" :aria-pressed="!won" @click="setUnit('USD')">{{ t('money.dollar') }}</button>
      </div>
    </div>
    <div class="money-line">
      <span v-if="!won" class="sign fig" aria-hidden="true">$</span>
      <input
        :id="id"
        :value="shown"
        type="number"
        inputmode="decimal"
        :min="won ? (allowZero ? 0 : 10) : min"
        :step="won ? 'any' : step"
        :required="required"
        :placeholder="placeholder"
        :aria-invalid="invalid || undefined"
        :aria-describedby="[locale === 'ko' ? `${id}-other` : '', describedby ?? ''].filter(Boolean).join(' ') || undefined"
        @input="read(($event.target as HTMLInputElement).value)"
      />
      <span v-if="won" class="sign won" aria-hidden="true">{{ t('money.won') }}</span>
    </div>
    <p v-if="locale === 'ko'" :id="`${id}-other`" class="other">{{ other }}</p>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { moneyUnit, type MoneyUnit } from '@/composables/useMoneyUnit'
import { EXAMPLE_KRW_PER_USD, formatWon, usdFromWon, wonFromUsd } from '@/utils/exampleRate'
import { formatNumber, formatUsd } from '@/utils/localeFormat'

withDefaults(
  defineProps<{
    id: string
    label: string
    required?: boolean
    /** 달러로 적을 때의 최솟값과 간격 */
    min?: string
    step?: string
    allowZero?: boolean
    placeholder?: string
    invalid?: boolean
    describedby?: string
  }>(),
  { min: '0.0001', step: '0.0001', placeholder: undefined, describedby: undefined }
)

/** US dollars; '' while the field is empty */
const amount = defineModel<number | ''>({ required: true })

const { t, locale } = useI18n()
const won = computed(() => locale.value === 'ko' && moneyUnit.value === 'KRW')

/** 방문자가 적은 숫자와 그때의 단위. 환산한 값으로 바꿔 쓰지 않도록 그대로 둔다. */
const typed = ref<{ text: string; unit: MoneyUnit; usd: number | '' } | null>(null)
const unit = computed<MoneyUnit>(() => (won.value ? 'KRW' : 'USD'))

const shown = computed(() => {
  if (typed.value && typed.value.unit === unit.value && typed.value.usd === amount.value) return typed.value.text
  if (amount.value === '') return ''
  return String(won.value ? wonFromUsd(amount.value) : amount.value)
})

const other = computed(() => {
  const rate = t('money.rate', { won: formatNumber(EXAMPLE_KRW_PER_USD, locale.value, 0) })
  if (amount.value === '') return rate
  const value = won.value ? t('money.asDollar', { amount: formatUsd(amount.value, locale.value) }) : t('money.asWon', { amount: formatWon(amount.value) })
  return `${value} (${rate})`
})

function read(text: string) {
  const value = text === '' ? '' : Number(text)
  const usd = value === '' || Number.isNaN(value) ? '' : won.value ? usdFromWon(value) : value
  typed.value = { text, unit: unit.value, usd }
  amount.value = usd
}

function setUnit(next: MoneyUnit) {
  moneyUnit.value = next
}

// 달러 칸에 원 금액을 적은 사람이 단위를 바꾸면, 적은 숫자를 그대로 원으로 읽는다
watch(unit, (next, before) => {
  if (before === 'USD' && next === 'KRW' && locale.value === 'ko' && typed.value?.unit === 'USD' && typed.value.usd === amount.value) {
    read(typed.value.text)
  }
})
</script>

<style scoped>
.money-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0 var(--space-3);
}

.money-head label {
  font-size: var(--text-xs);
  font-weight: 600;
  line-height: 1.3;
  color: var(--ink-2);
}

.unit {
  display: inline-flex;
  margin-left: auto;
}

.unit button {
  position: relative;
  min-width: 44px;
  min-height: 32px;
  padding: 0 var(--space-2);
  border: 1px solid var(--ink-3);
  color: var(--ink-2);
  font-size: var(--text-xs);
  font-weight: 600;
}

/* the drawn button stays small; the tap area is 44px tall */
.unit button::after {
  content: '';
  position: absolute;
  inset: -6px 0;
}

.unit button + button {
  border-left: 0;
}

.unit button[aria-pressed='true'] {
  background-color: var(--ink);
  border-color: var(--ink);
  color: var(--paper);
}

.money-line {
  position: relative;
}

.sign {
  position: absolute;
  top: 50%;
  left: var(--space-3);
  transform: translateY(-50%);
  color: var(--ink-2);
  pointer-events: none;
}

.sign.won {
  right: var(--space-3);
  left: auto;
}

.money-line input {
  font-family: var(--font-figure);
  font-variant-numeric: tabular-nums;
  appearance: textfield;
}

.money-line input::-webkit-inner-spin-button {
  display: none;
}

.sign:first-child + input {
  padding-left: calc(var(--space-3) + 1.1rem);
}

.money-line input:has(+ .won) {
  padding-right: calc(var(--space-3) + 1.6rem);
}

.other {
  margin: 0;
  color: var(--ink-2);
  font-size: var(--text-xs);
  line-height: 1.45;
}
</style>
