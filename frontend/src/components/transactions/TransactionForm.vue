<!--
  TransactionForm: the ledger's next blank line.
  Cash entries ask for one amount; trades ask for symbol, quantity and price and offer the sample close for the day.
-->
<template>
  <section id="tx-entry" class="block entry" aria-labelledby="entry-heading">
    <div class="block-head">
      <h2 id="entry-heading">{{ t('transactions.newHeading') }}</h2>
      <p>
        {{ copied ? t('transactions.copiedHint') : t('transactions.requiredHint') }}
        <template v-if="!copied && lastPriceDay">{{ t('transactions.dateHint', { date: formatSessionDay(lastPriceDay, locale) }) }}</template>
      </p>
    </div>
    <form class="entry-line" @submit.prevent="submit">
      <div class="field f-date">
        <label for="timestamp">{{ t('transactions.dateTime') }}</label>
        <input id="timestamp" v-model="draft.timestamp" type="datetime-local" required />
      </div>
      <div class="field f-type">
        <label for="type">{{ t('transactions.typeRequired') }}</label>
        <select id="type" v-model="draft.type" required>
          <option v-for="type in TRANSACTION_TYPES" :key="type" :value="type">{{ transactionTypeLabel(type) }}</option>
        </select>
      </div>

      <div v-if="isCash" class="field f-num">
        <label for="amount">{{ t('transactions.amountRequired') }}</label>
        <input id="amount" v-model.number="draft.amount" type="number" inputmode="decimal" step="0.01" min="0.01" placeholder="1000.00" required />
      </div>
      <template v-else>
        <div class="field f-symbol">
          <label for="symbol">{{ t('transactions.symbolRequired') }}</label>
          <input
            id="symbol"
            v-model="draft.symbol"
            type="text"
            placeholder="AAPL"
            maxlength="32"
            autocapitalize="characters"
            autocomplete="off"
            list="priced-symbols"
            aria-describedby="symbol-hint"
            required
          />
          <datalist id="priced-symbols">
            <option v-for="symbol in pricedSymbols" :key="symbol" :value="symbol"></option>
          </datalist>
        </div>
        <div class="field f-num">
          <label for="qty">{{ t('transactions.quantityRequired') }}</label>
          <input id="qty" v-model.number="draft.qty" type="number" inputmode="decimal" step="0.00000001" min="0.00000001" placeholder="10" required />
        </div>
        <div class="field f-num">
          <label for="price">{{ t('transactions.priceRequired') }}</label>
          <input id="price" v-model.number="draft.price" type="number" inputmode="decimal" step="0.0001" min="0.0001" placeholder="150.00" required />
        </div>
      </template>

      <div class="field f-num">
        <label for="fee">{{ t('transactions.colFee') }}</label>
        <input id="fee" v-model.number="draft.fee" type="number" inputmode="decimal" step="0.01" min="0" placeholder="0.00" />
      </div>
      <div class="field f-note">
        <label for="note">{{ t('transactions.colNote') }}</label>
        <input id="note" v-model="draft.note" type="text" maxlength="500" :placeholder="t('transactions.notePlaceholder')" />
      </div>

      <div id="symbol-hint" class="entry-hints" aria-live="polite">
        <template v-if="!isCash">
          <p v-if="suggestion">
            {{ t(isPastPrices ? 'transactions.closeHintPast' : 'transactions.closeHint', { symbol, date: formatSessionDay(suggestion.date, locale), price: formatUsd(suggestion.close, locale) }) }}
            <button type="button" class="link-btn" @click="draft.price = suggestion.close">{{ t('transactions.usePrice') }}</button>
          </p>
          <p v-else-if="pricedSymbols.length">{{ t('transactions.symbolHint', { symbols: pricedSymbols.join(', ') }) }}</p>
          <p v-if="held !== null">
            {{ t('transactions.heldHint', { count: formatShares(held, locale), symbol }) }}
            <button v-if="held > 0" type="button" class="link-btn" @click="draft.qty = held">{{ t('transactions.sellAll') }}</button>
          </p>
        </template>
      </div>

      <div class="entry-foot">
        <p class="entry-total">
          <label for="transaction-total">{{ t('transactions.colTotal') }}</label>
          <output id="transaction-total" class="fig">{{ total === null ? '-' : formatUsd(total, locale) }}</output>
          <span v-if="cashAfter !== null" class="muted" :class="{ loss: cashAfter < 0 }">{{ t('transactions.cashAfterEntry', { amount: signed(cashAfter) }) }}</span>
        </p>
        <div class="entry-actions">
          <button type="button" class="btn btn--quiet" @click="reset">{{ t('common.reset') }}</button>
          <button type="submit" class="btn btn--primary" :disabled="transactionStore.isLoading">
            {{ transactionStore.isLoading ? t('transactions.adding') : t('transactions.addTransaction') }}
          </button>
        </div>
      </div>
      <p v-if="error" class="error-message" role="alert">{{ error }}</p>
    </form>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useConfigStore } from '@/stores/configStore'
import { useTransactionStore } from '@/stores/transactionStore'
import { candleRepository } from '@/services/db/repositories'
import type { Candle } from '@/services/db/schema'
import { cashChange, isCashMovement } from '@/utils/cashLedger'
import { formatSessionDay, formatShares, formatUsd } from '@/utils/localeFormat'
import { failureMessage, transactionTypeLabel } from '@/utils/localizedMessages'
import { logger } from '@/utils/logger'
import {
  closeOnOrBefore, defaultTradeTime, draftTotal, emptyDraft, sharesHeldAt, toTransactionRequest, type TransactionDraft
} from '@/utils/transactionDraft'
import { normalizeSymbol } from '@/utils/symbol'
import { TRANSACTION_TYPES } from '@/utils/transactionFilter'

const props = defineProps<{ portfolioId: number; initial?: TransactionDraft | null }>()
const emit = defineEmits<{ saved: [] }>()

const { t, locale } = useI18n()
const configStore = useConfigStore()
const transactionStore = useTransactionStore()

const copied = ref(Boolean(props.initial))
const draft = ref<TransactionDraft>({ ...(props.initial ?? emptyDraft()) })
const pricedSymbols = ref<string[]>([])
const candles = ref<Candle[]>([])
const lastPriceDay = ref<string>()
let pendingSubmit: { body: string; key: string } | null = null

const isCash = computed(() => isCashMovement(draft.value.type))
const symbol = computed(() => normalizeSymbol(draft.value.symbol) ?? '')
const total = computed(() => draftTotal(draft.value))

const suggestion = computed(() => closeOnOrBefore(candles.value, draft.value.timestamp.slice(0, 10)))

/** 시세가 끝난 뒤의 날짜: 그날의 종가가 아니라 마지막 종가로 평가한다 */
const isPastPrices = computed(() => Boolean(suggestion.value && suggestion.value === candles.value.at(-1) && draft.value.timestamp.slice(0, 10) > suggestion.value.date))

/** 매도할 때만: 그 시각에 가지고 있던 주식 수 */
const held = computed(() => {
  const at = new Date(draft.value.timestamp)
  if (draft.value.type !== 'SELL' || !symbol.value || Number.isNaN(at.getTime())) return null
  return sharesHeldAt(transactionStore.ledgerRows, symbol.value, at)
})

const cashAfter = computed(() => {
  const { balance } = transactionStore.cashLedger
  if (balance === null || total.value === null) return null
  return balance + (cashChange(toTransactionRequest({ ...draft.value, timestamp: '2024-01-01' }, props.portfolioId)) ?? 0)
})

// 스토어 오류 원문은 그대로 두고 표시할 때 현재 언어 제목과 함께 보여준다
const error = computed(() =>
  transactionStore.error ? failureMessage('transactions.createFailed', transactionStore.error) : ''
)

function signed(value: number) {
  return `${value < 0 ? '-' : ''}${formatUsd(Math.abs(value), locale.value)}`
}

const blank = () => emptyDraft(defaultTradeTime(lastPriceDay.value, transactionStore.ledgerRows))

function reset() {
  pendingSubmit = null
  copied.value = false
  draft.value = blank()
  transactionStore.clearError()
}

async function submit() {
  if (transactionStore.isLoading) return
  const request = toTransactionRequest(draft.value, props.portfolioId)

  // Retain the key while retrying an unchanged submission after an uncertain response.
  let idempotencyKey: string | undefined
  if (configStore.isLiveMode) {
    const body = JSON.stringify(request)
    if (pendingSubmit?.body !== body) pendingSubmit = { body, key: crypto.randomUUID() }
    idempotencyKey = pendingSubmit.key
  }
  if (await transactionStore.createTransaction(request, idempotencyKey)) {
    reset()
    emit('saved')
  }
}

watch(symbol, async (next) => {
  const rows = next ? await loadCandles(next) : []
  // 더 늦게 입력한 심볼의 시세를 덮어쓰지 않는다
  if (next === symbol.value) candles.value = rows
}, { immediate: true })

/** 시세는 입력 도움말일 뿐이므로 읽지 못해도 거래 입력을 막지 않는다 */
async function loadCandles(of: string): Promise<Candle[]> {
  try {
    return await candleRepository.findBySymbol(of)
  } catch (err) {
    logger.warn('Failed to read sample prices', { error: String(err) })
    return []
  }
}

onMounted(async () => {
  transactionStore.clearError()
  try {
    const untouched = draft.value.timestamp
    pricedSymbols.value = await candleRepository.listSymbols()
    lastPriceDay.value = await candleRepository.lastDay()
    // 시세를 읽는 사이에 고친 날짜는 바꾸지 않는다
    if (!props.initial && draft.value.timestamp === untouched) draft.value.timestamp = blank().timestamp
  } catch (err) {
    logger.warn('Failed to list sample symbols', { error: String(err) })
  }
})
</script>

<style scoped>
.entry {
  margin-bottom: var(--space-10);
}

.entry-line {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr));
  gap: var(--space-4);
  align-items: end;
}

.f-date {
  grid-column: span 2;
}

.f-note {
  grid-column: 1 / -1;
}

.entry-hints {
  grid-column: 1 / -1;
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1) var(--space-6);
  color: var(--ink-2);
}

.entry-hints:empty {
  display: none;
}

.entry-hints p {
  max-width: none;
  margin: 0;
}

.link-btn {
  min-height: 32px;
  padding: 0 var(--space-1);
  color: var(--blue-pencil);
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 0.2em;
}

.entry-foot {
  grid-column: 1 / -1;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3) var(--space-6);
  padding-top: var(--space-4);
  border-top: 1px solid var(--rule);
}

.entry-total {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--space-1) var(--space-3);
  max-width: none;
  margin: 0;
}

.entry-total .loss {
  color: var(--red-pencil);
}

.entry-total label {
  color: var(--ink-2);
  font-size: var(--text-xs);
  font-weight: 600;
}

.entry-total output {
  font-size: var(--text-xl);
  font-weight: 600;
}

.entry-actions {
  display: flex;
  gap: var(--space-2);
  align-items: center;
}

.error-message {
  grid-column: 1 / -1;
  margin: 0;
  color: var(--red-pencil);
}

@media (max-width: 720px) {
  .entry {
    padding: var(--space-4);
  }

  .entry-line {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .f-date {
    grid-column: 1 / -1;
  }

  .entry-actions {
    width: 100%;
  }

  .entry-actions .btn--primary {
    flex: 1;
  }
}
</style>
