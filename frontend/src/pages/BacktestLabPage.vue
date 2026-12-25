<template>
  <div class="page backtest-page">
    <TitleBlock :title="t('backtest.title')" sheet="04 / 04">
      {{ t('backtest.subtitle') }}
    </TitleBlock>

    <!-- Beginner Presets -->
    <section class="block presets-section" aria-labelledby="presets-heading">
      <div class="block-head">
        <h2 id="presets-heading">{{ t('backtest.presetsTitle') }}</h2>
        <p>{{ t('backtest.presetsDesc') }}</p>
      </div>
      <div class="presets-grid">
        <button
          v-for="preset in EXAMPLE_SCENARIOS"
          :key="preset.symbol"
          type="button"
          class="preset-card"
          :disabled="isRunning || !symbols.includes(preset.symbol)"
          @click="applyScenario(preset)"
        >
          <span class="preset-title">{{ t(`backtest.${preset.key}Title`) }}</span>
          <span class="preset-desc">{{ t(`backtest.${preset.key}Desc`) }}</span>
          <span class="preset-action">{{ t('backtest.presetApply') }}<ArrowRight aria-hidden="true" /></span>
        </button>
      </div>
    </section>

    <div class="lab-grid">
      <section class="block given" aria-labelledby="given-heading">
        <div class="block-head">
          <h2 id="given-heading">{{ t('backtest.given') }}</h2>
        </div>
        <form class="form-grid" novalidate @submit.prevent="runBacktest()">
          <div class="field">
            <label for="bt-symbol">
              {{ t('backtest.symbol') }}
              <HelpTooltip :text="t('terms.symbolSpy')" term="SPY" />
            </label>
            <select id="bt-symbol" v-model="form.symbol" required @change="resetDateRange">
              <option v-if="symbols.length === 0" value="" disabled>{{ t('backtest.loadingData') }}</option>
              <option v-for="symbol in symbols" :key="symbol" :value="symbol">{{ symbol }}</option>
            </select>
          </div>
          <div class="field">
            <label for="bt-interval">
              {{ t('backtest.interval') }}
              <HelpTooltip :text="t('terms.dca')" :term="t('backtest.interval')" :tip="t('terms.dcaTip')" />
            </label>
            <select id="bt-interval" v-model="form.interval" required>
              <option value="WEEKLY">{{ t('backtest.weekly') }}</option>
              <option value="MONTHLY">{{ t('backtest.monthly') }}</option>
            </select>
          </div>
          <div class="field">
            <label for="bt-start">{{ t('backtest.startDate') }}</label>
            <input
              id="bt-start"
              v-model="form.startDate"
              type="date"
              required
              :aria-invalid="hasError('dates')"
              :aria-describedby="hasError('dates') ? 'bt-date-error' : undefined"
            />
          </div>
          <div class="field">
            <label for="bt-end">{{ t('backtest.endDate') }}</label>
            <input
              id="bt-end"
              v-model="form.endDate"
              type="date"
              required
              :aria-invalid="hasError('dates')"
              :aria-describedby="hasError('dates') ? 'bt-date-error' : undefined"
            />
          </div>
          <div class="field">
            <label for="bt-capital">
              {{ t('backtest.initialCapital') }}
              <HelpTooltip :text="t('terms.initialCapital')" :term="t('backtest.initialCapital')" />
            </label>
            <input
              id="bt-capital"
              v-model.number="form.capital"
              type="number"
              inputmode="decimal"
              min="0.01"
              step="any"
              required
              :aria-invalid="hasError('capital')"
              :aria-describedby="hasError('capital') ? 'bt-amount-error' : undefined"
            />
          </div>
          <div class="field">
            <label for="bt-dca">
              {{ t('backtest.dcaAmount') }}
              <HelpTooltip :text="t('terms.dcaAmount')" :term="t('backtest.dcaAmount')" />
            </label>
            <input
              id="bt-dca"
              v-model.number="form.dcaAmount"
              type="number"
              inputmode="decimal"
              min="0.01"
              step="any"
              required
              :aria-invalid="hasError('dcaAmount')"
              :aria-describedby="hasError('dcaAmount') ? 'bt-amount-error' : undefined"
            />
          </div>
          <p v-if="hasError('dates')" id="bt-date-error" class="form-error" role="alert">
            {{ t('backtest.dateError') }}
          </p>
          <p v-if="hasError('capital') || hasError('dcaAmount')" id="bt-amount-error" class="form-error" role="alert">
            {{ t('backtest.amountError', { max: formatUsd(MAX_BACKTEST_AMOUNT, locale, 0) }) }}
          </p>
          <p class="fair-note">{{ t('backtest.fairNote') }}</p>
          <div class="form-actions">
            <button class="btn btn--primary run-btn" type="submit" :disabled="isRunning || !canRun">
              <Play v-if="!isRunning" aria-hidden="true" />
              <span v-else class="run-spinner spinner" aria-hidden="true"></span>
              {{ isRunning ? t('backtest.running') : t('backtest.run') }}
            </button>
            <span v-if="dataRange" class="range-note fig">{{ t('backtest.dataRange', { range: `${day(dataRange.start)} → ${day(dataRange.end)}` }) }}</span>
          </div>
        </form>
      </section>

      <section ref="resultsRef" class="block results" aria-labelledby="results-heading" :aria-busy="isRunning">
        <div class="block-head">
          <h2 id="results-heading">{{ t('backtest.results') }}</h2>
          <p v-if="run">{{ run.scenario.symbol }} · {{ day(run.sessions[0]!) }} → {{ day(run.sessions.at(-1)!) }}</p>
        </div>

        <LoadingSpinner v-if="isRunning" :message="t('backtest.running')" />

        <template v-else-if="run">
          <div class="verdict" role="status">
            <p class="verdict-line">
              <strong>{{ verdict }}</strong>
              <span v-if="run.result.comparison.winner !== 'TIE'" class="verdict-diff">
                {{ t('backtest.difference') }}
                <span class="fig">{{ formatUsd(Math.abs(run.result.comparison.dcaDifference), locale) }}</span>
              </span>
            </p>
          </div>
          <p class="verdict-basis">
            {{ t('backtest.verdictBasis', {
              capital: formatUsd(run.scenario.capital, locale),
              avg: formatUsd(run.result.dcaStrategy.avgCost, locale),
              first: formatUsd(run.result.lumpSumStrategy.avgCost, locale)
            }) }}
            <template v-if="run.result.dcaStrategy.cashLeft >= 0.005">
              {{ t('backtest.cashLeftNote', { cash: formatUsd(run.result.dcaStrategy.cashLeft, locale) }) }}
            </template>
          </p>

          <div class="ledger-scroll">
            <table class="compare">
              <thead>
                <tr>
                  <td></td>
                  <th scope="col" class="num"><i class="key key-dca" aria-hidden="true"></i>{{ t('backtest.chartDca') }}</th>
                  <th scope="col" class="num"><i class="key key-lump" aria-hidden="true"></i>{{ t('backtest.lumpSum') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in comparisonRows" :key="row.label" :class="{ 'row-total': row.total }">
                  <th scope="row">{{ row.label }}</th>
                  <td class="num">{{ row.format(run.result.dcaStrategy) }}</td>
                  <td class="num">{{ row.format(run.result.lumpSumStrategy) }}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <SessionChart class="curve" :dates="run.sessions" :series="chartSeries" :label="t('backtest.chartLabel')">
            <template #caption>{{ t('backtest.chartCaption') }}</template>
          </SessionChart>

          <details class="buys">
            <summary>{{ t('backtest.buysHeading', { count: run.result.dcaStrategy.trades.length }, run.result.dcaStrategy.trades.length) }}</summary>
            <div class="ledger-scroll">
              <table>
                <thead>
                  <tr>
                    <th scope="col">{{ t('backtest.buyDate') }}</th>
                    <th scope="col" class="num">{{ t('backtest.buyPrice') }}</th>
                    <th scope="col" class="num">{{ t('backtest.buyAmount') }}</th>
                    <th scope="col" class="num">{{ t('backtest.buyShares') }}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="trade in run.result.dcaStrategy.trades" :key="trade.date">
                    <td>{{ day(trade.date) }}</td>
                    <td class="num">{{ formatUsd(trade.price, locale) }}</td>
                    <td class="num">{{ formatUsd(trade.cost, locale) }}</td>
                    <td class="num">{{ formatNumber(trade.shares, locale, 4) }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </details>

          <div class="result-foot">
            <p>{{ t('backtest.limits') }}</p>
            <CopyButton :label="t('backtest.copyLink')" :text="shareUrl" />
          </div>
        </template>

        <EmptySheet v-else>
          {{ problem ?? t('backtest.empty') }}
        </EmptySheet>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref, shallowRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { ArrowRight, Play } from 'lucide-vue-next'
import { candleRepository } from '@/services/db/repositories'
import { useToast } from '@/composables/useToast'
import CopyButton from '@/components/common/CopyButton.vue'
import TitleBlock from '@/components/pad/TitleBlock.vue'
import EmptySheet from '@/components/pad/EmptySheet.vue'
import LoadingSpinner from '@/components/common/LoadingSpinner.vue'
import HelpTooltip from '@/components/common/HelpTooltip.vue'
import SessionChart, { type ChartSeries } from '@/components/charts/SessionChart.vue'
import { MAX_BACKTEST_AMOUNT, type BacktestParams, type BacktestResult, type StrategyResult } from '@/utils/backtest'
import {
  EXAMPLE_SCENARIOS,
  capitalForEveryPurchase,
  MIN_SESSIONS,
  hasScenarioQuery,
  invalidFields,
  scenarioFromQuery,
  scenarioToQuery,
  type BacktestScenario,
  type ScenarioField,
  type ScenarioInput
} from '@/utils/backtestScenario'
import { formatNumber, formatSessionDay, formatShares, formatSignedPercent, formatUsd } from '@/utils/localeFormat'
import { failureMessage } from '@/utils/localizedMessages'
import { logger } from '@/utils/logger'
import type { BacktestWorkerResponse } from '@/workers/backtestWorker'

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const toast = useToast()

const symbols = ref<string[]>([])
const isRunning = ref(false)
// 결과는 실행 당시의 조건과 함께 둔다: 폼을 고쳐도 이미 나온 결과의 설명은 바뀌지 않는다
const run = shallowRef<{ scenario: BacktestScenario; sessions: string[]; result: BacktestResult } | null>(null)
const problem = ref<string | null>(null)
const resultsRef = ref<HTMLElement | null>(null)
const dataRange = ref<{ start: string; end: string } | null>(null)
const form = reactive<BacktestScenario>({
  symbol: '',
  startDate: '',
  endDate: '',
  capital: 10000,
  dcaAmount: 500,
  interval: 'MONTHLY'
})

// 심볼과 기간이 채워지기 전(시세 로딩 중)에는 오류로 표시하지 않는다
const errors = computed(() => (form.symbol ? invalidFields(form) : []))
const canRun = computed(() => form.symbol !== '' && errors.value.length === 0)

function hasError(field: ScenarioField): boolean {
  return errors.value.includes(field)
}

const shareUrl = computed(() =>
  run.value ? new URL(router.resolve({ path: '/backtest', query: scenarioToQuery(run.value.scenario) }).href, window.location.origin).href : ''
)

const verdict = computed(() => {
  const winner = run.value?.result.comparison.winner
  if (winner === 'TIE') return t('backtest.verdictTie')
  return winner === 'DCA' ? t('backtest.verdictDca') : t('backtest.verdictLump')
})

const comparisonRows = computed(() => {
  const usd = (value: number) => formatUsd(value, locale.value)
  return [
    { label: t('backtest.totalInvested'), format: (s: StrategyResult) => usd(s.totalInvested) },
    { label: t('backtest.purchases'), format: (s: StrategyResult) => formatNumber(s.trades.length, locale.value, 0) },
    { label: t('backtest.averageCost'), format: (s: StrategyResult) => usd(s.avgCost) },
    { label: t('backtest.sharesHeld'), format: (s: StrategyResult) => formatShares(s.totalShares, locale.value) },
    { label: t('backtest.finalValue'), format: (s: StrategyResult) => usd(s.finalValue) },
    { label: t('backtest.cashLeft'), format: (s: StrategyResult) => usd(s.cashLeft) },
    { label: t('backtest.endingValue'), total: true, format: (s: StrategyResult) => usd(s.endingValue) },
    { label: t('backtest.returnPct'), format: (s: StrategyResult) => formatSignedPercent(s.budgetReturnPercentage, locale.value) },
    { label: t('backtest.maxDrawdown'), format: (s: StrategyResult) => `${formatNumber(s.maxDrawdown, locale.value)}%` }
  ]
})

const chartSeries = computed<ChartSeries[]>(() => {
  const curve = run.value?.result.curve ?? []
  return [
    { label: t('backtest.chartDca'), tone: 'primary', values: curve.map((point) => point.dcaValue) },
    { label: t('backtest.chartLump'), tone: 'secondary', values: curve.map((point) => point.lumpValue) }
  ]
})

/** 선택한 심볼의 시세 전체 기간으로 날짜를 맞추고 그 거래일 목록을 돌려준다 */
async function resetDateRange(): Promise<string[]> {
  const symbol = form.symbol
  const dates = (await candleRepository.findBySymbol(symbol)).map((candle) => candle.date)
  // 조회하는 사이 다른 심볼을 골랐으면 늦게 온 응답을 버린다
  if (form.symbol !== symbol || dates.length === 0) return dates
  form.startDate = dates[0]!
  form.endDate = dates.at(-1)!
  dataRange.value = { start: form.startDate, end: form.endDate }
  return dates
}

/**
 * 프리셋·투자 계획·공유 링크의 조건을 폼에 채우고 실행한다.
 * stayInPlace는 방문자가 누르지 않은 첫 실행에서 화면을 움직이지 않게 한다.
 * 시작 자금이 없으면 기간 안의 모든 회차를 살 수 있는 금액으로 정한다.
 */
async function applyScenario(input: ScenarioInput, options?: { stayInPlace: boolean }) {
  if (isRunning.value) return
  form.symbol = input.symbol
  form.interval = input.interval
  form.dcaAmount = input.dcaAmount
  const dates = await resetDateRange()
  if (input.startDate) form.startDate = input.startDate
  if (input.endDate) form.endDate = input.endDate
  const sessions = dates.filter((date) => date >= form.startDate && date <= form.endDate)
  form.capital = input.capital ?? capitalForEveryPurchase(sessions, input.interval, input.dcaAmount)
  await runBacktest(options)
}

async function runBacktest({ stayInPlace } = { stayInPlace: false }) {
  if (isRunning.value) return
  if (!canRun.value) {
    run.value = null
    problem.value = t('backtest.invalidInput')
    return
  }

  const scenario = { ...form }
  isRunning.value = true
  run.value = null
  problem.value = null

  try {
    const candles = (await candleRepository.findBySymbol(scenario.symbol))
      .filter((candle) => candle.date >= scenario.startDate && candle.date <= scenario.endDate)
      .map(({ date, close }) => ({ date, close }))

    if (candles.length < MIN_SESSIONS) {
      problem.value = t('backtest.insufficientData', { count: candles.length, min: MIN_SESSIONS })
      return
    }

    const result = await runInWorker({
      initialCapital: scenario.capital,
      dcaAmount: scenario.dcaAmount,
      dcaInterval: scenario.interval,
      candles
    })
    run.value = { scenario, sessions: candles.map((candle) => candle.date), result }
    // 새로고침하거나 주소를 공유해도 같은 결과가 나오게 한다
    if (route.path === '/backtest') await router.replace({ query: scenarioToQuery(scenario) })
  } catch (error) {
    logger.error('Backtest failed', error)
    // 워커 오류(ErrorEvent)도 Error와 같이 메시지를 사유로 보여준다
    const detail = error instanceof Error || error instanceof ErrorEvent ? error.message : null
    problem.value = failureMessage('backtest.failed', detail)
  } finally {
    isRunning.value = false
    if (!stayInPlace) await revealResults()
  }
}

/** 좁은 화면에서는 결과가 폼 아래에 있으므로, 화면 밖이면 결과로 이동한다 */
async function revealResults() {
  await nextTick()
  const top = resultsRef.value?.getBoundingClientRect().top ?? 0
  if (top > window.innerHeight * 0.75 || top < -window.innerHeight * 0.5) resultsRef.value?.scrollIntoView({ block: 'start' })
}

function runInWorker(params: BacktestParams): Promise<BacktestResult> {
  const worker = new Worker(new URL('../workers/backtestWorker.ts', import.meta.url), { type: 'module' })
  return new Promise<BacktestResult>((resolve, reject) => {
    worker.onmessage = ({ data }: MessageEvent<BacktestWorkerResponse>) => {
      if (data.type === 'success') resolve(data.data)
      else reject(new Error(data.error))
    }
    worker.onerror = reject
    worker.postMessage({ type: 'runBacktest', params })
  }).finally(() => worker.terminate())
}

// 표시용 날짜 (입력 필드의 YYYY-MM-DD 값은 그대로 둔다)
function day(value: string): string {
  return value ? formatSessionDay(value, locale.value) : ''
}

onMounted(async () => {
  try {
    symbols.value = await candleRepository.listSymbols()
    const linked = scenarioFromQuery(route.query)
    if (linked && symbols.value.includes(linked.symbol)) {
      await applyScenario(linked)
      return
    }
    // 주소에 조건이 없으면 빈 결과 대신 첫 예시를 바로 풀어 보여준다
    const example = EXAMPLE_SCENARIOS.find(({ symbol }) => symbols.value.includes(symbol))
    if (example && !linked && !hasScenarioQuery(route.query)) {
      await applyScenario(example, { stayInPlace: true })
      return
    }
    if (linked) problem.value = t('backtest.unknownSymbol', { symbol: linked.symbol })
    else if (hasScenarioQuery(route.query)) problem.value = t('backtest.unreadableLink')
    if (symbols.value.length > 0) {
      form.symbol = symbols.value[0]!
      await resetDateRange()
    }
  } catch (error) {
    logger.error('Failed to load backtest symbols', error)
    toast.error(failureMessage('backtest.symbolsFailed', error instanceof Error ? error.message : null))
  }
})
</script>

<style scoped>
.lab-grid {
  display: grid;
  grid-template-columns: minmax(0, 4fr) minmax(0, 8fr);
  gap: var(--space-12);
  align-items: start;
}

.lab-grid .block + .block {
  margin-top: 0;
}

.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-5) var(--space-4);
}

.form-error {
  grid-column: 1 / -1;
  margin: 0;
  color: var(--red-pencil);
  font-size: var(--text-sm);
}

.form-actions {
  grid-column: 1 / -1;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: var(--space-2);
  margin-top: var(--space-2);
}

.run-btn {
  min-height: 52px;
  font-size: var(--text-lg);
}

.run-spinner {
  width: 16px;
  height: 16px;
  border: 2px solid currentColor;
  border-right-color: transparent;
  border-radius: 50%;
}

.range-note {
  font-size: var(--text-sm);
  line-height: 1.5;
  color: var(--ink-2);
}

/* the answer, boxed by hand once the run lands: the box is drawn left to right */
.verdict {
  position: relative;
  display: inline-block;
  max-width: 100%;
  margin: var(--space-2) 0 var(--space-6);
  padding: var(--space-3) var(--space-5);
  background: var(--verdict-bg);
}

.verdict::after {
  content: '';
  position: absolute;
  inset: 0;
  border: 2px solid var(--verdict-border);
  pointer-events: none;
  animation: box-draw 700ms var(--ease-out) 700ms both;
}

@keyframes box-draw {
  from {
    clip-path: inset(0 100% 0 0);
  }
  to {
    clip-path: inset(0 0 0 0);
  }
}

.verdict-line {
  position: relative;
  margin: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--space-2) var(--space-4);
  color: var(--highlight-ink);
}

.verdict-line strong {
  font-family: var(--font-label);
  font-size: var(--text-2xl);
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.02em;
}

.verdict-diff {
  font-size: var(--text-base);
}

.results {
  scroll-margin-top: 5rem;
}

.verdict-basis {
  margin-bottom: var(--space-6);
}

.fair-note {
  grid-column: 1 / -1;
  margin: 0;
  color: var(--ink-2);
  font-size: var(--text-xs);
}

.compare {
  margin-bottom: var(--space-8);
}

.compare thead td {
  border-bottom: 2px solid var(--rule-strong);
}

.compare thead th {
  color: var(--ink);
  font-size: var(--text-sm);
}

.compare tbody th {
  border-bottom: 1px solid var(--rule);
  font-size: var(--text-sm);
  font-weight: 400;
  white-space: normal;
}

.compare .row-total th,
.compare .row-total td {
  border-top: 3px double var(--rule-strong);
  color: var(--ink);
  font-weight: 600;
}

.key {
  display: inline-block;
  width: 18px;
  margin-right: var(--space-2);
  vertical-align: middle;
  border-top: 2.5px solid var(--series-1);
}

.key-lump {
  border-top-color: var(--series-2);
}

.curve {
  margin-bottom: var(--space-6);
}

.buys summary {
  min-height: 44px;
  padding: var(--space-3) 0;
  font-weight: 600;
  cursor: pointer;
}

.buys td {
  font-size: var(--text-xs);
}

.result-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3) var(--space-6);
  margin-top: var(--space-5);
  padding-top: var(--space-4);
  border-top: 1px solid var(--rule);
}

.result-foot p {
  flex: 1 1 20rem;
  margin: 0;
  color: var(--ink-2);
}

.presets-section {
  margin-bottom: var(--space-8);
}

.presets-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: var(--space-4);
}

.preset-card {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  text-align: left;
  padding: var(--space-4);
  background-color: var(--paper-raised);
  border: 1px solid var(--rule-strong);
  cursor: pointer;
  transition: background-color var(--dur-fast) var(--ease-out);
}

.preset-card:not(:disabled):hover {
  border-color: var(--ink);
  background-color: var(--paper-sunk);
}

.preset-card:disabled {
  cursor: not-allowed;
  opacity: 0.6;
}

.preset-title {
  margin-bottom: var(--space-1);
  font-size: var(--text-lg);
  font-weight: 600;
  color: var(--ink);
}

.preset-desc {
  flex-grow: 1;
  margin-bottom: var(--space-3);
  color: var(--ink-2);
}

.preset-action {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  font-weight: 600;
  color: var(--ink);
}

.preset-action svg {
  width: 18px;
  height: 18px;
}

@media (max-width: 1080px) {
  .lab-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 560px) {
  .form-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .compare th,
  .compare td {
    padding-inline: var(--space-1);
    font-size: var(--text-xs);
  }

  .compare thead th {
    white-space: normal;
  }
}
</style>
