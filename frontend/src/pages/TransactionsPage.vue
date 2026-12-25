<template>
  <div class="page transactions-page">
    <TitleBlock :title="t('transactions.title')" sheet="02 / 04">
      <template v-if="portfolioStore.currentPortfolio" #default>{{ displaySampleText(portfolioStore.currentPortfolio.name, locale) }}</template>
      <template #actions>
        <button
          type="button"
          class="btn"
          :class="showAddForm ? '' : 'btn--primary'"
          :aria-expanded="showAddForm"
          aria-controls="tx-entry"
          @click="showAddForm ? closeForm() : openForm()"
        >
          <component :is="showAddForm ? X : Plus" aria-hidden="true" />
          {{ showAddForm ? t('common.cancel') : t('transactions.addTransaction') }}
        </button>
        <button type="button" class="btn" :disabled="isImporting" @click="triggerCsvImport">
          <Upload aria-hidden="true" />
          {{ isImporting ? t('transactions.importing', { progress }) : t('transactions.importCsv') }}
        </button>
        <button type="button" class="btn" :disabled="transactionStore.transactions.length === 0" @click="exportCsv">
          <Download aria-hidden="true" />
          {{ t('transactions.exportCsv') }}
        </button>
        <input
          ref="fileInputRef"
          type="file"
          accept=".csv"
          class="visually-hidden"
          tabindex="-1"
          aria-hidden="true"
          @change="handleCsvFile"
        />
      </template>
    </TitleBlock>

    <LoadingSpinner v-if="isLoading" :message="t('transactions.loading')" />

    <EmptySheet v-else-if="!authStore.isAuthenticated">
      {{ t('transactions.pleaseLogin') }}
      <template #action>
        <router-link to="/login" class="btn btn--primary">{{ t('common.goToLogin') }}</router-link>
      </template>
    </EmptySheet>

    <EmptySheet v-else-if="!portfolioStore.currentPortfolio">
      {{ t('transactions.noPortfolio') }}
      <template #action>
        <router-link to="/dashboard" class="btn btn--primary">{{ t('common.goToDashboard') }}</router-link>
      </template>
    </EmptySheet>

    <div v-else class="transactions-content">
      <CashSummary
        v-if="transactionStore.transactions.length > 0"
        :ledger="transactionStore.cashLedger"
        :rows="transactionStore.ledgerRows"
      />

      <TransactionForm
        v-if="showAddForm"
        :key="formKey"
        :portfolio-id="portfolioStore.currentPortfolio.id"
        :initial="copiedDraft"
        @saved="handleSaved"
      />

      <!-- Ledger -->
      <section class="block" aria-labelledby="ledger-heading">
        <div class="block-head">
          <h2 id="ledger-heading" tabindex="-1">{{ t('transactions.allTransactions', { count: transactionStore.transactions.length }) }}</h2>
          <p>{{ t('transactions.beginnerTip') }}</p>
        </div>

        <div class="filter-bar">
          <div class="search">
            <Search class="search-icon" aria-hidden="true" />
            <label for="tx-search" class="sr-only">{{ t('transactions.searchLabel') }}</label>
            <input
              id="tx-search"
              v-model="searchQuery"
              class="input"
              type="search"
              :placeholder="t('transactions.searchLabel')"
              autocomplete="off"
            />
          </div>
          <div class="type-seg" role="group" :aria-label="t('transactions.filterByType')">
            <button
              v-for="option in typeOptions"
              :key="option"
              type="button"
              class="seg"
              :aria-pressed="filterType === option"
              @click="filterType = option"
            >
              {{ option === 'ALL' ? t('transactions.allTypes') : transactionTypeLabel(option) }}
              <span class="seg-count fig">{{ typeCounts[option] }}</span>
            </button>
          </div>
        </div>

        <p v-if="isFiltered" class="filter-status" aria-live="polite">
          <i18n-t scope="global" keypath="transactions.showing" tag="span">
            <template #shown><span class="fig">{{ filteredTransactions.length }}</span></template>
            <template #total><span class="fig">{{ transactionStore.transactions.length }}</span></template>
          </i18n-t>
          <button type="button" class="btn btn--quiet btn--sm" @click="clearFilters">{{ t('transactions.clearFilters') }}</button>
        </p>

        <EmptySheet v-if="transactionStore.transactions.length === 0">
          {{ t('transactions.empty') }}
          <template #action>
            <button type="button" class="btn btn--primary" @click="openForm()">
              <Plus aria-hidden="true" />
              {{ t('transactions.addTransaction') }}
            </button>
          </template>
        </EmptySheet>

        <EmptySheet v-else-if="filteredTransactions.length === 0" compact>
          {{ t('transactions.noMatch') }}
          <template #action>
            <button type="button" class="btn btn--sm" @click="clearFilters">{{ t('transactions.clearFilters') }}</button>
          </template>
        </EmptySheet>

        <TransactionLedger
          v-else
          ref="ledgerRef"
          :transactions="filteredTransactions"
          :cash="transactionStore.cashLedger"
          :busy="transactionStore.isLoading"
          @copy="handleCopy"
          @remove="handleDelete"
        />
      </section>

      <details class="csv-help">
        <summary>{{ t('transactions.csvHelpHeading') }}</summary>
        <p>{{ t('transactions.csvHelpBody') }}</p>
        <dl>
          <div v-for="column in CSV_COLUMNS" :key="column">
            <dt class="fig">{{ column }}</dt>
            <dd>{{ t(`transactions.csvColumns.${column}`) }}</dd>
          </div>
        </dl>
        <button type="button" class="btn btn--sm" @click="downloadExample">
          <Download aria-hidden="true" />
          {{ t('transactions.csvExample') }}
        </button>
      </details>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, nextTick, onMounted, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { Plus, X, Upload, Download, Search } from 'lucide-vue-next'
import { useAuthStore } from '@/stores/authStore'
import { usePortfolioStore } from '@/stores/portfolioStore'
import { useTransactionStore } from '@/stores/transactionStore'
import { useAnalyticsStore } from '@/stores/analyticsStore'
import { useCsvImport } from '@/composables/useCsvImport'
import { useToast } from '@/composables/useToast'
import TitleBlock from '@/components/pad/TitleBlock.vue'
import EmptySheet from '@/components/pad/EmptySheet.vue'
import LoadingSpinner from '@/components/common/LoadingSpinner.vue'
import CashSummary from '@/components/transactions/CashSummary.vue'
import TransactionForm from '@/components/transactions/TransactionForm.vue'
import TransactionLedger from '@/components/transactions/TransactionLedger.vue'
import type { TransactionResponse } from '@/services/api/schemas'
import {
  TRANSACTION_TYPES,
  filterTransactions,
  countByType,
  filterFromQuery,
  filterToQuery,
  type TypeFilter
} from '@/utils/transactionFilter'
import { CSV_COLUMNS, csvFileName, downloadCsv, transactionsToCsv } from '@/utils/csvExport'
import { toDateInputValue } from '@/utils/dateInput'
import { failureMessage, transactionTypeLabel } from '@/utils/localizedMessages'
import { displaySampleText } from '@/utils/sampleText'
import { draftFromTransaction, type TransactionDraft } from '@/utils/transactionDraft'

const router = useRouter()
const route = useRoute()
const { t, locale } = useI18n()
const authStore = useAuthStore()
const portfolioStore = usePortfolioStore()
const transactionStore = useTransactionStore()
const analyticsStore = useAnalyticsStore()
const toast = useToast()
const { isImporting, progress, importFile } = useCsvImport()

const isLoading = ref(false)
const showAddForm = ref(false)
const copiedDraft = ref<TransactionDraft | null>(null)
/** 다른 행을 복사하면 폼을 새로 그린다 */
const formKey = ref(0)
const ledgerRef = ref<InstanceType<typeof TransactionLedger> | null>(null)
const fileInputRef = ref<HTMLInputElement | null>(null)

// 필터 상태는 URL 쿼리(?type=&q=)에 보존되어 새로고침/공유 시 유지된다
const initialFilter = filterFromQuery(route.query)
const filterType = ref<TypeFilter>(initialFilter.type)
const searchQuery = ref(initialFilter.query)
const typeOptions: TypeFilter[] = ['ALL', ...TRANSACTION_TYPES]

const filteredTransactions = computed(() =>
  filterTransactions(transactionStore.sortedTransactions.map((tx) => ({ ...tx, note: displaySampleText(tx.note, locale.value) })), { type: filterType.value, query: searchQuery.value })
)

const typeCounts = computed(() => countByType(transactionStore.transactions))

const isFiltered = computed(() => filterType.value !== 'ALL' || searchQuery.value.trim() !== '')

function clearFilters() {
  filterType.value = 'ALL'
  searchQuery.value = ''
}

watch([filterType, searchQuery], () => {
  router.replace({ query: filterToQuery({ type: filterType.value, query: searchQuery.value }) })
})

// 데이터 로드
async function loadData() {
  if (!authStore.isAuthenticated) {
    router.push('/login')
    return
  }

  if (!portfolioStore.currentPortfolio) {
    // 포트폴리오 목록 조회
    await portfolioStore.fetchPortfolios()
  }

  if (portfolioStore.currentPortfolio) {
    isLoading.value = true
    try {
      await transactionStore.fetchTransactions(portfolioStore.currentPortfolio.id)
      if (transactionStore.error) {
        toast.error(failureMessage('transactions.loadFailed', transactionStore.error))
      }
      await analyticsStore.fetchAnalytics(portfolioStore.currentPortfolio.id)
    } catch (error) {
      console.error('Failed to load transactions:', error)
      toast.error(failureMessage('transactions.loadFailed', error instanceof Error ? error.message : null))
    } finally {
      isLoading.value = false
    }
  }
}

async function refreshAnalytics() {
  if (portfolioStore.currentPortfolio) await analyticsStore.fetchAnalytics(portfolioStore.currentPortfolio.id)
}

function openForm(draft: TransactionDraft | null = null) {
  copiedDraft.value = draft
  formKey.value += 1
  showAddForm.value = true
}

function closeForm() {
  showAddForm.value = false
  transactionStore.clearError()
}

async function handleCopy(tx: TransactionResponse) {
  openForm(draftFromTransaction(tx))
  await nextTick()
  document.getElementById('tx-entry')?.scrollIntoView({ block: 'center' })
  document.getElementById('timestamp')?.focus({ preventScroll: true })
}

async function handleSaved() {
  closeForm()
  toast.success(t('transactions.saved'))
  await refreshAnalytics()
}

async function handleDelete(id: number) {
  if (transactionStore.isLoading) return
  const position = filteredTransactions.value.findIndex((tx) => tx.id === id)
  if (!(await transactionStore.deleteTransaction(id))) {
    // 폼의 오류 줄은 입력 폼이 열려 있을 때만 보이므로 삭제 거부는 toast로 알린다
    toast.error(failureMessage('transactions.deleteFailed', transactionStore.error))
    transactionStore.clearError()
    await ledgerRef.value?.closeConfirm(id)
    return
  }
  toast.warning(t('transactions.deleted'))
  // 지운 행의 버튼이 사라지므로 그 자리에 온 행으로, 남은 행이 없으면 목록 제목으로 포커스를 옮긴다
  const next = filteredTransactions.value[position] ?? filteredTransactions.value.at(-1)
  if (next) await ledgerRef.value?.closeConfirm(next.id)
  else document.getElementById('ledger-heading')?.focus()
  await refreshAnalytics()
}

function exportCsv() {
  const name = portfolioStore.currentPortfolio?.name ?? ''
  downloadCsv(transactionsToCsv(transactionStore.transactions), csvFileName(name, toDateInputValue()))
  toast.success(t('transactions.exportComplete', { count: transactionStore.transactions.length }, transactionStore.transactions.length))
}

const EXAMPLE_ROWS: TransactionResponse[] = [
  { id: 1, portfolioId: 0, type: 'DEPOSIT', qty: 5000, price: 1, fee: 0, timestamp: '2024-01-02T09:00:00.000Z', note: 'Example deposit' },
  { id: 2, portfolioId: 0, type: 'BUY', symbol: 'SPY', qty: 5, price: 476.24, fee: 1, timestamp: '2024-01-02T14:30:00.000Z', note: 'Example buy' }
]

function downloadExample() {
  downloadCsv(transactionsToCsv(EXAMPLE_ROWS), 'finlab-example.csv')
}

function triggerCsvImport() {
  fileInputRef.value?.click()
}

async function handleCsvFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file || !portfolioStore.currentPortfolio || isImporting.value) return

  const outcome = await importFile(file, portfolioStore.currentPortfolio.id, async (request) =>
    (await transactionStore.createTransaction(request)) ? null : (transactionStore.error ?? t('transactions.createFailed'))
  )
  transactionStore.clearError()
  // 같은 파일을 고쳐서 다시 고를 수 있게 한다
  input.value = ''
  if (outcome.complete) toast.success(outcome.message)
  else toast.error(outcome.message)
  await refreshAnalytics()
}

onMounted(loadData)
</script>

<style scoped>
.filter-bar {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-4);
  align-items: center;
  margin-bottom: var(--space-4);
}

.search {
  position: relative;
  flex: 1 1 16rem;
  max-width: 24rem;
}

.search-icon {
  position: absolute;
  left: var(--space-3);
  top: 50%;
  width: 18px;
  height: 18px;
  transform: translateY(-50%);
  color: var(--ink-2);
  pointer-events: none;
}

.search .input {
  padding-left: var(--space-10);
}

.type-seg {
  display: inline-flex;
  flex-wrap: wrap;
  border: 1.5px solid var(--rule-strong);
}

.seg {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  min-height: 44px;
  padding: 0 var(--space-4);
  font-weight: 600;
  color: var(--ink);
}

.seg + .seg {
  border-left: 1px solid var(--rule);
}

.seg:hover {
  background-color: var(--paper-sunk);
}

.seg[aria-pressed='true'] {
  background-color: var(--ink);
  color: var(--paper);
}

.seg-count {
  font-size: var(--text-xs);
}

.filter-status {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  margin: 0 0 var(--space-3);
  font-size: var(--text-sm);
  color: var(--ink-2);
}

.csv-help {
  margin-top: var(--space-8);
}

.csv-help summary {
  min-height: 44px;
  padding: var(--space-3) 0;
  font-weight: 600;
  cursor: pointer;
}

.csv-help dl {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(17rem, 1fr));
  gap: var(--space-3) var(--space-8);
  margin: 0 0 var(--space-5);
}

.csv-help dt {
  font-weight: 600;
}

.csv-help dd {
  margin: 0;
  color: var(--ink-2);
}

@media (max-width: 720px) {
  .search {
    max-width: none;
  }

  .type-seg {
    width: 100%;
  }

  .seg {
    flex: 1 1 auto;
    justify-content: center;
    padding: 0 var(--space-2);
  }
}
</style>
