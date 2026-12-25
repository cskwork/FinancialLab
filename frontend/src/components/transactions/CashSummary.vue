<!--
  CashSummary: how much cash the ledger leaves, and what it was made of.
  The balance is the one highlighted answer on the transactions sheet.
-->
<template>
  <AnswerStrip
    :label="t('transactions.cashBalance')"
    :value="ledger.balance === null ? t('transactions.cashUnknown') : formatBalance(ledger.balance)"
    :plain="ledger.balance === null"
    :negative="(ledger.balance ?? 0) < 0"
    :parts="parts"
    :note-is-warning="ledger.firstShortfall !== null"
  >
    <template v-if="!ledger.tracksCash && ledger.unrecorded === 0">{{ t('transactions.cashNotTracked') }}</template>
    <template v-else-if="ledger.unrecorded > 0">
      {{ t('transactions.cashUnrecorded', { count: ledger.unrecorded }, ledger.unrecorded) }}
    </template>
    <template v-else-if="ledger.firstShortfall">
      {{ t('transactions.cashShortfall', { date: shortfallDate, amount: formatUsd(-ledger.firstShortfall.balance, locale) }) }}
    </template>
    <template v-else>{{ t('transactions.cashExplained') }}</template>
  </AnswerStrip>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import AnswerStrip from '@/components/pad/AnswerStrip.vue'
import type { Transaction } from '@/services/db/schema'
import type { CashLedger } from '@/utils/cashLedger'
import { formatDate, formatUsd } from '@/utils/localeFormat'

const props = defineProps<{ ledger: CashLedger; rows: Transaction[] }>()
const { t, locale } = useI18n()

const parts = computed(() => [
  { label: t('transactions.cashDeposited'), value: formatUsd(props.ledger.deposited, locale.value) },
  { label: t('transactions.cashWithdrawn'), value: formatUsd(props.ledger.withdrawn, locale.value) },
  { label: t('transactions.cashBought'), value: formatUsd(props.ledger.bought, locale.value) },
  { label: t('transactions.cashSold'), value: formatUsd(props.ledger.sold, locale.value) },
  { label: t('transactions.cashFees'), value: formatUsd(props.ledger.fees, locale.value) }
])

const shortfallDate = computed(() => {
  const row = props.rows.find(({ id }) => id === props.ledger.firstShortfall?.id)
  return row ? formatDate(row.timestamp, locale.value) : ''
})

function formatBalance(value: number) {
  return `${value < 0 ? '-' : ''}${formatUsd(Math.abs(value), locale.value)}`
}
</script>
