<!--
  TransactionLedger: every entry with the cash left after it.
  On phones a row folds to a few lines instead of a card with nine labelled fields. The fee joins the
  shares and price there, so the line still adds up to the total.
-->
<template>
  <div class="ledger-scroll">
    <table class="transactions-table">
      <thead>
        <tr>
          <th scope="col">{{ t('transactions.colDate') }}</th>
          <th scope="col">{{ t('transactions.colType') }}</th>
          <th scope="col">{{ t('transactions.colSymbol') }}</th>
          <th scope="col" class="num">{{ t('transactions.colQuantity') }}</th>
          <th scope="col" class="num">{{ t('transactions.colPrice') }}</th>
          <th scope="col" class="num">{{ t('transactions.colFee') }}</th>
          <th scope="col" class="num">{{ t('transactions.colTotal') }}</th>
          <th v-if="cash.tracksCash" scope="col" class="num">{{ t('transactions.colCashAfter') }}</th>
          <th scope="col">{{ t('transactions.colNote') }}</th>
          <th scope="col"><span class="sr-only">{{ t('transactions.colActions') }}</span></th>
        </tr>
      </thead>
      <tbody>
        <template v-for="tx in transactions" :key="tx.id">
          <tr>
            <td :data-label="t('transactions.colDate')" class="tx-date">
              <time :datetime="tx.timestamp"><span class="wide-only">{{ formatDateTime(tx.timestamp, locale) }}</span><span class="phone-only">{{ formatShortDateTime(tx.timestamp, locale) }}</span></time>
            </td>
            <td :data-label="t('transactions.colType')" class="tx-kind">
              <span class="tx-type" :class="`type-${tx.type.toLowerCase()}`">{{ transactionTypeLabel(tx.type) }}</span>
            </td>
            <td :data-label="t('transactions.colSymbol')" class="tx-symbol">{{ isCashMovement(tx.type) ? '' : tx.symbol }}</td>
            <td :data-label="t('transactions.colQuantity')" class="num tx-qty">
              <template v-if="!isCashMovement(tx.type)">
                {{ formatShares(tx.qty ?? 0, locale) }}<span class="phone-only"> × {{ formatUsd(tx.price ?? 0, locale) }}{{ tx.fee > 0 ? ', ' : '' }}</span>
              </template>
              <span v-if="tx.fee > 0" class="phone-only phone-fee">{{ t('transactions.feePart', { fee: formatUsd(tx.fee, locale) }) }}</span>
            </td>
            <td :data-label="t('transactions.colPrice')" class="num tx-price">
              {{ isCashMovement(tx.type) ? '' : formatUsd(tx.price ?? 0, locale) }}
            </td>
            <td :data-label="t('transactions.colFee')" class="num tx-fee">{{ tx.fee > 0 ? formatUsd(tx.fee, locale) : '' }}</td>
            <td :data-label="t('transactions.colTotal')" class="num tx-total" :class="{ unknown: netAmount(tx) === null }">
              {{ netAmount(tx) === null ? t('transactions.noAmount') : formatUsd(netAmount(tx)!, locale) }}
            </td>
            <td v-if="cash.tracksCash" :data-label="t('transactions.colCashAfter')" class="num tx-cash" :class="{ loss: isShort(tx.id) }">
              <span class="phone-only cash-key">{{ t('transactions.cashBalance') }}</span>{{ balanceText(tx.id) }}
            </td>
            <td :data-label="t('transactions.colNote')" class="tx-note">{{ tx.note }}</td>
            <td :data-label="t('transactions.colActions')" class="tx-actions">
              <button
                type="button"
                class="icon-btn"
                :aria-label="t('transactions.copyLabel', rowName(tx))"
                :title="t('transactions.copy')"
                @click="emit('copy', tx)"
              >
                <Copy aria-hidden="true" />
              </button>
              <button
                :id="`tx-delete-${tx.id}`"
                type="button"
                class="icon-btn danger"
                :aria-label="t('transactions.deleteLabel', rowName(tx))"
                :title="t('common.delete')"
                @click="deleting = tx.id"
              >
                <Trash2 aria-hidden="true" />
              </button>
            </td>
          </tr>
          <tr v-if="deleting === tx.id" class="confirm-row">
            <td colspan="10">
              <ConfirmStrip
                :message="t('transactions.confirmDelete', rowName(tx))"
                :busy="busy"
                @confirm="emit('remove', tx.id)"
                @cancel="closeConfirm(tx.id)"
              />
            </td>
          </tr>
        </template>
      </tbody>
    </table>
  </div>
</template>

<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Copy, Trash2 } from 'lucide-vue-next'
import ConfirmStrip from '@/components/common/ConfirmStrip.vue'
import type { TransactionResponse } from '@/services/api/schemas'
import { isCashMovement, netAmount, type CashLedger } from '@/utils/cashLedger'
import { formatDateTime, formatShortDateTime, formatShares, formatUsd } from '@/utils/localeFormat'
import { transactionTypeLabel } from '@/utils/localizedMessages'

const props = defineProps<{ transactions: TransactionResponse[]; cash: CashLedger; busy: boolean }>()
const emit = defineEmits<{ copy: [tx: TransactionResponse]; remove: [id: number] }>()

const { t, locale } = useI18n()
const deleting = ref<number | null>(null)

const balanceOf = (id: number) => props.cash.steps.get(id)?.balance ?? null
const isShort = (id: number) => (balanceOf(id) ?? 0) < -0.005

function balanceText(id: number) {
  const balance = balanceOf(id)
  if (balance === null) return '?'
  return `${isShort(id) ? '-' : ''}${formatUsd(Math.abs(balance), locale.value)}`
}

function rowName(tx: TransactionResponse) {
  return { type: transactionTypeLabel(tx.type), symbol: tx.symbol ?? '', date: formatDateTime(tx.timestamp, locale.value) }
}

/** 삭제가 거부되거나 취소되면 확인 줄을 닫고 원래 버튼으로 포커스를 돌려준다 */
async function closeConfirm(id: number) {
  deleting.value = null
  await nextTick()
  document.getElementById(`tx-delete-${id}`)?.focus()
}

watch(() => props.transactions, (rows) => {
  if (!rows.some(({ id }) => id === deleting.value)) deleting.value = null
})

defineExpose({ closeConfirm })
</script>

<style scoped>
.transactions-table td {
  font-size: var(--text-xs);
}

.tx-date {
  white-space: nowrap;
  color: var(--ink-2);
}

.tx-type {
  font-family: var(--font-label);
  font-weight: 700;
  letter-spacing: var(--tracking-label);
}

.type-sell,
.type-withdraw {
  color: var(--red-pencil);
}

.type-deposit {
  color: var(--blue-pencil);
}

.tx-symbol,
.tx-total {
  font-weight: 600;
}

.tx-total.unknown {
  color: var(--ink-2);
  font-family: var(--font-body);
  font-weight: 400;
}

.tx-cash {
  color: var(--ink-2);
}

.tx-cash.loss {
  color: var(--red-pencil);
}

.tx-note {
  max-width: 18rem;
  color: var(--ink-2);
  overflow-wrap: anywhere;
}

.tx-actions {
  width: 1%;
  white-space: nowrap;
  text-align: right;
}

.transactions-table .tx-actions {
  padding-block: 0;
}

.icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  color: var(--ink-2);
}

.icon-btn:hover {
  color: var(--ink);
  background-color: var(--paper);
}

.icon-btn.danger:hover {
  color: var(--red-pencil);
}

.icon-btn svg {
  width: 18px;
  height: 18px;
}

.confirm-row,
.confirm-row:hover {
  background-color: var(--paper-sunk);
}

.phone-only {
  display: none;
}

@media (max-width: 720px) {
  .transactions-table thead {
    display: none;
  }

  .transactions-table,
  .transactions-table tbody {
    display: block;
  }

  .transactions-table tr {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto 44px;
    grid-template-areas:
      'date date date copy'
      'type symbol total copy'
      'qty qty qty copy'
      'note note cash copy';
    column-gap: var(--space-3);
    align-items: baseline;
    padding: var(--space-3) 0;
    border-bottom: 1px solid var(--rule);
  }

  .transactions-table tr:hover {
    background: none;
  }

  .transactions-table td {
    padding: 2px 0;
    border: 0;
  }

  .phone-only {
    display: inline;
  }

  .wide-only {
    display: none;
  }

  .cash-key {
    margin-right: var(--space-2);
    font-family: var(--font-body);
  }

  .tx-kind { grid-area: type; }
  .tx-symbol { grid-area: symbol; }
  .tx-date { grid-area: date; }
  .tx-qty { grid-area: qty; color: var(--ink-2); }
  .transactions-table .tx-qty { white-space: normal; }
  .phone-fee { white-space: nowrap; }
  .tx-note { grid-area: note; max-width: none; }
  .tx-cash { grid-area: cash; }
  .tx-price,
  .tx-fee { display: none; }

  .transactions-table .tx-total {
    grid-area: total;
    font-size: var(--text-base);
  }

  .tx-actions {
    grid-area: copy;
    display: flex;
    flex-direction: column;
    align-self: center;
    width: 44px;
  }

  .transactions-table .confirm-row {
    display: block;
    padding: var(--space-3) var(--space-4);
  }

  .confirm-row td {
    display: block;
  }
}

/* 가장 좁은 화면에서는 메모와 잔액을 한 줄에 두면 복사·삭제 버튼이 밀려나므로 줄을 나눈다 */
@media (max-width: 360px) {
  .transactions-table tr:not(.confirm-row) {
    grid-template-areas:
      'date date date copy'
      'type symbol total copy'
      'qty qty qty copy'
      'note note note copy'
      'cash cash cash copy';
  }
}
</style>
