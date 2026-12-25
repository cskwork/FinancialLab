<template>
  <div class="page backtest-page">
    <TitleBlock :title="t('backtest.title')" sheet="04 / 04">
      {{ t('backtest.subtitle') }}
    </TitleBlock>

    <div class="lab-grid">
      <div class="inputs">
        <section class="block given" aria-labelledby="given-heading">
          <div class="block-head">
            <h2 id="given-heading">{{ t('backtest.given') }}</h2>
          </div>
          <form class="form-grid" novalidate @submit.prevent="runBacktest()">
            <MoneyField
              id="bt-dca"
              v-model="form.dcaAmount"
              class="wide amount"
              :label="t(`backtest.amount.${form.interval}`)"
              required
              min="0.01"
              step="any"
              :invalid="hasError('dcaAmount')"
              :describedby="hasError('dcaAmount') ? 'bt-amount-error' : undefined"
            />
            <p v-if="hasError('dcaAmount')" id="bt-amount-error" class="form-error" role="alert">
              {{ t('backtest.amountError', { min: money(0.01), max: inWon ? money(MAX_BACKTEST_AMOUNT) : formatUsd(MAX_BACKTEST_AMOUNT, locale, 0) }) }}
            </p>
            <div class="field">
              <label for="bt-interval">{{ t('backtest.interval') }}<HelpTooltip :text="t('terms.dca')" :term="t('backtest.split.MONTHLY')" :tip="t('terms.dcaTip')" /></label>
              <select id="bt-interval" v-model="form.interval" required>
                <option value="WEEKLY">{{ t('backtest.weekly') }}</option>
                <option value="MONTHLY">{{ t('backtest.monthly') }}</option>
              </select>
            </div>
            <div class="field">
              <label for="bt-symbol">{{ t('backtest.symbol') }}</label>
              <select id="bt-symbol" v-model="form.symbol" required :aria-describedby="about(form.symbol) ? 'bt-symbol-about' : undefined" @change="resetDateRange">
                <option v-if="symbols.length === 0" value="" disabled>{{ t('backtest.loadingData') }}</option>
                <option v-for="symbol in symbols" :key="symbol" :value="symbol">{{ symbol }}</option>
              </select>
            </div>
            <p v-if="about(form.symbol)" id="bt-symbol-about" class="field-note">{{ about(form.symbol) }}</p>

            <fieldset class="period">
              <legend>{{ t('backtest.period') }}</legend>
              <p v-if="dataRange" id="bt-range" class="field-note">
                {{ t('backtest.dataRange', { start: day(dataRange.start), end: day(dataRange.end), length: lengthOf(dataRange.start, dataRange.end) }) }}
              </p>
              <div v-for="field in PERIOD_FIELDS" :key="field.id" class="field">
                <label :for="field.id">{{ t(field.label) }}</label>
                <input
                  :id="field.id"
                  v-model="form[field.key]"
                  type="date"
                  required
                  :min="dataRange?.start"
                  :max="dataRange?.end"
                  :aria-invalid="hasError('dates') || hasError('range')"
                  :aria-describedby="hasError('dates') || hasError('range') ? 'bt-date-error' : 'bt-range'"
                />
              </div>
              <p v-if="hasError('dates')" id="bt-date-error" class="form-error" role="alert">{{ t('backtest.dateError') }}</p>
              <p v-else-if="hasError('range') && dataRange" id="bt-date-error" class="form-error" role="alert">
                {{ rangeProblem }}
                <button type="button" class="btn btn--sm" @click="useWholeRange">{{ t('backtest.useWholeRange') }}</button>
              </p>
            </fieldset>

            <details ref="capitalRef" class="advanced">
              <summary>{{ t('backtest.advanced') }}</summary>
              <MoneyField
                id="bt-capital"
                v-model="form.capital"
                :label="t('backtest.initialCapital')"
                allow-zero
                min="0"
                step="any"
                :invalid="hasError('capital')"
                describedby="bt-capital-note"
              />
              <p id="bt-capital-note" class="field-note">{{ t('backtest.capitalNote') }}</p>
              <p v-if="hasError('capital')" class="form-error" role="alert">
                {{ t('backtest.amountError', { min: money(0.01), max: inWon ? money(MAX_BACKTEST_AMOUNT) : formatUsd(MAX_BACKTEST_AMOUNT, locale, 0) }) }}
              </p>
            </details>

            <div class="form-actions">
              <p v-if="canRun" class="schedule" aria-live="polite">{{ schedule }}</p>
              <button class="btn btn--primary run-btn" type="submit" :disabled="isRunning || !canRun">
                <Play v-if="!isRunning" aria-hidden="true" />
                <span v-else class="run-spinner spinner" aria-hidden="true"></span>
                {{ isRunning ? t('backtest.running') : t('backtest.run') }}
              </button>
            </div>
          </form>
        </section>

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
              <span class="preset-action"><span class="sr-only">{{ t('backtest.presetApply') }}</span><ArrowRight aria-hidden="true" /></span>
            </button>
          </div>
        </section>
      </div>

      <section ref="resultsRef" class="block results" aria-labelledby="results-heading" :aria-busy="isRunning">
        <div class="block-head">
          <h2 id="results-heading">{{ t('backtest.results') }}</h2>
          <p v-if="run">{{ run.scenario.symbol }} · {{ day(run.sessions[0]!) }} → {{ day(run.sessions.at(-1)!) }}</p>
        </div>

        <LoadingSpinner v-if="isRunning" :message="t('backtest.running')" />

        <template v-else-if="run">
          <p v-if="run.shortened" class="shortened" role="status">
            {{ t('backtest.shortened', { start: day(run.sessions[0]!), end: day(run.sessions.at(-1)!) }) }}
          </p>
          <div class="verdict" role="status">
            <p class="verdict-lead">{{ t('backtest.answerLead', { length: lengthOf(run.sessions[0]!, run.sessions.at(-1)!), count: run.result.dcaStrategy.trades.length, invested: money(run.result.dcaStrategy.totalInvested) }, run.result.dcaStrategy.trades.length) }}</p>
            <p class="verdict-value fig">
              <strong class="answer">{{ money(run.result.dcaStrategy.finalValue) }}</strong>
              <span :class="{ negative: run.result.dcaStrategy.totalReturn < 0 }">
                {{ inWon ? formatSignedWon(run.result.dcaStrategy.totalReturn) : formatSignedUsd(run.result.dcaStrategy.totalReturn, locale) }} ({{ formatSignedPercent(returnOnInvested, locale) }})
              </span>
            </p>
            <p v-if="locale === 'ko'" class="verdict-won">
              {{ t(inWon ? 'backtest.answerInDollars' : 'backtest.answerInWon', {
                invested: otherMoney(run.result.dcaStrategy.totalInvested),
                value: otherMoney(run.result.dcaStrategy.finalValue),
                rate: t('money.rate', { won: formatNumber(EXAMPLE_KRW_PER_USD, locale, 0) })
              }) }}
            </p>
          </div>

          <h3 class="compare-heading">{{ t('backtest.compareHeading') }}</h3>
          <p class="verdict-basis">
            {{ t('backtest.compareLump', { capital: formatUsd(run.scenario.capital, locale), lump: formatUsd(run.result.lumpSumStrategy.endingValue, locale) }) }}
            <template v-if="hasCashLeft">{{ t('backtest.cashLeftNote', { cash: formatUsd(run.result.dcaStrategy.cashLeft, locale), total: formatUsd(run.result.dcaStrategy.endingValue, locale) }) }}</template>
            <strong>{{ verdict }}</strong>
          </p>

          <div class="ledger-scroll">
            <table class="compare">
              <thead>
                <tr>
                  <td></td>
                  <th scope="col" class="num"><i class="key key-dca" aria-hidden="true"></i>{{ t(`backtest.split.${run.scenario.interval}`) }}</th>
                  <th scope="col" class="num"><i class="key key-lump" aria-hidden="true"></i>{{ t('backtest.lumpSum') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in comparisonRows" :key="row.label" :class="{ 'row-total': row.total }">
                  <th scope="row">{{ row.label }}<HelpTooltip v-if="row.help" :text="row.help" :term="row.label" /></th>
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
import { moneyUnit } from '@/composables/useMoneyUnit'
import MoneyField from '@/components/common/MoneyField.vue'
import CopyButton from '@/components/common/CopyButton.vue'
import TitleBlock from '@/components/pad/TitleBlock.vue'
import EmptySheet from '@/components/pad/EmptySheet.vue'
import LoadingSpinner from '@/components/common/LoadingSpinner.vue'
import HelpTooltip from '@/components/common/HelpTooltip.vue'
import SessionChart, { type ChartSeries } from '@/components/charts/SessionChart.vue'
import { MAX_BACKTEST_AMOUNT, purchaseDates, type BacktestParams, type BacktestResult, type StrategyResult } from '@/utils/backtest'
import {
  EXAMPLE_SCENARIOS,
  capitalForEveryPurchase,
  clampPeriod,
  MIN_SESSIONS,
  hasScenarioQuery,
  invalidFields,
  periodLength,
  scenarioFromQuery,
  scenarioToQuery,
  type BacktestScenario,
  type PriceRange,
  type ScenarioField,
  type ScenarioInput
} from '@/utils/backtestScenario'
import { EXAMPLE_KRW_PER_USD, formatSignedWon, formatWon } from '@/utils/exampleRate'
import { formatNumber, formatSessionDay, formatShares, formatSignedPercent, formatSignedUsd, formatUsd } from '@/utils/localeFormat'
import { failureMessage } from '@/utils/localizedMessages'
import { logger } from '@/utils/logger'
import type { BacktestWorkerResponse } from '@/workers/backtestWorker'

const PERIOD_FIELDS = [
  { id: 'bt-start', key: 'startDate', label: 'backtest.startDate' },
  { id: 'bt-end', key: 'endDate', label: 'backtest.endDate' }
] as const

const { t, te, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const toast = useToast()

const symbols = ref<string[]>([])
const isRunning = ref(false)
// 결과는 실행 당시의 조건과 함께 둔다: 폼을 고쳐도 이미 나온 결과의 설명은 바뀌지 않는다
const run = shallowRef<{ scenario: BacktestScenario; sessions: string[]; result: BacktestResult; shortened: boolean } | null>(null)
const problem = ref<string | null>(null)
const resultsRef = ref<HTMLElement | null>(null)
const dataRange = ref<PriceRange | null>(null)
/** 선택한 종목의 시세가 있는 날 */
const pricedDays = shallowRef<string[]>([])
const capitalRef = ref<HTMLDetailsElement | null>(null)
// capital이 비었거나 0이면 모든 회차를 살 수 있는 금액으로 정한다: 매달 넣기만 할 사람은 시작 자금을 몰라도 된다
const form = reactive<Omit<BacktestScenario, 'capital' | 'dcaAmount'> & { capital: number | ''; dcaAmount: number | '' }>({
  symbol: '',
  startDate: '',
  endDate: '',
  capital: '',
  dcaAmount: 100,
  interval: 'MONTHLY'
})

// 심볼과 기간이 채워지기 전(시세 로딩 중)에는 오류로 표시하지 않는다
const buyDays = computed(() => purchaseDates(pricedDays.value.filter((date) => date >= form.startDate && date <= form.endDate), form.interval))
const scenario = computed<BacktestScenario>(() => {
  const dcaAmount = form.dcaAmount || 0
  return { ...form, dcaAmount, capital: form.capital || capitalForEveryPurchase(buyDays.value, form.interval, dcaAmount) }
})

const errors = computed(() => {
  if (!form.symbol) return []
  // 금액이 잘못되면 거기서 계산한 자금도 잘못된 값이다. 고칠 칸 하나만 알린다.
  const fields = invalidFields(scenario.value, dataRange.value)
  return form.capital ? fields : fields.filter((field) => field !== 'capital')
})
const canRun = computed(() => form.symbol !== '' && errors.value.length === 0)

function hasError(field: ScenarioField): boolean {
  return errors.value.includes(field)
}

const shareUrl = computed(() =>
  run.value ? new URL(router.resolve({ path: '/backtest', query: scenarioToQuery(run.value.scenario) }).href, window.location.origin).href : ''
)

/** 실행하기 전에 무엇을 계산할지 한 문장으로 확인한다 */
const schedule = computed(() => {
  const count = buyDays.value.length
  const spent = Math.min(count * (form.dcaAmount || 0), scenario.value.capital)
  return t('backtest.schedule', { count, total: money(spent) }, count)
})

const rangeProblem = computed(() =>
  dataRange.value ? t('backtest.rangeError', { start: day(dataRange.value.start), end: day(dataRange.value.end) }) : ''
)

// 답은 금액을 적은 단위로 먼저 말하고, 계산에 쓴 다른 단위를 바로 아래에 적는다
const inWon = computed(() => locale.value === 'ko' && moneyUnit.value === 'KRW')
const money = (usd: number) => (inWon.value ? formatWon(usd) : formatUsd(usd, locale.value))
const otherMoney = (usd: number) => (inWon.value ? formatUsd(usd, locale.value) : formatWon(usd))
/** 표의 수익률은 시작 자금 대비이지만, 답에서는 실제로 넣은 돈과 비교한다 */
const returnOnInvested = computed(() => {
  const dca = run.value?.result.dcaStrategy
  return dca && dca.totalInvested > 0 ? (dca.totalReturn / dca.totalInvested) * 100 : 0
})

const hasCashLeft = computed(() => (run.value?.result.dcaStrategy.cashLeft ?? 0) >= 0.005)

const about = (symbol: string) => (te(`backtest.about.${symbol}`) ? t(`backtest.about.${symbol}`) : '')

function lengthOf(start: string, end: string): string {
  const { unit, count } = periodLength(start, end)
  return t(`backtest.length.${unit}`, { count }, count)
}

const verdict = computed(() => {
  const winner = run.value?.result.comparison.winner
  if (!run.value || winner === 'TIE') return t('backtest.verdictTie')
  const amount = formatUsd(Math.abs(run.value.result.comparison.dcaDifference), locale.value)
  return t(winner === 'DCA' ? 'backtest.verdictDca' : 'backtest.verdictLump', { amount })
})

const comparisonRows = computed(() => {
  const usd = (value: number) => formatUsd(value, locale.value)
  // 남은 현금이 없으면 주식 평가액이 곧 최종 가치이므로 같은 숫자를 두 번 적지 않는다
  const cashRows = [
    { label: t('backtest.finalValue'), format: (s: StrategyResult) => usd(s.finalValue) },
    { label: t('backtest.cashLeft'), format: (s: StrategyResult) => usd(s.cashLeft) }
  ]
  const rows: Array<{ label: string; format: (s: StrategyResult) => string; total?: boolean; help?: string }> = [
    { label: t('backtest.totalInvested'), format: (s: StrategyResult) => usd(s.totalInvested) },
    { label: t('backtest.purchases'), format: (s: StrategyResult) => formatNumber(s.trades.length, locale.value, 0) },
    { label: t('backtest.averageCost'), format: (s: StrategyResult) => usd(s.avgCost) },
    { label: t('backtest.sharesHeld'), format: (s: StrategyResult) => formatShares(s.totalShares, locale.value) },
    ...(hasCashLeft.value ? cashRows : []),
    { label: t('backtest.endingValue'), total: true, format: (s: StrategyResult) => usd(s.endingValue) },
    { label: t('backtest.returnPct'), format: (s: StrategyResult) => formatSignedPercent(s.budgetReturnPercentage, locale.value) },
    { label: t('backtest.maxDrawdown'), help: t('terms.maxDrawdown'), format: (s: StrategyResult) => `${formatNumber(s.maxDrawdown, locale.value)}%` }
  ]
  return rows
})

const chartSeries = computed<ChartSeries[]>(() => {
  const curve = run.value?.result.curve ?? []
  return [
    { label: t(`backtest.split.${run.value?.scenario.interval ?? 'MONTHLY'}`), tone: 'primary', values: curve.map((point) => point.dcaValue) },
    { label: t('backtest.chartLump'), tone: 'secondary', values: curve.map((point) => point.lumpValue) }
  ]
})

/** 선택한 심볼의 시세 전체 기간으로 날짜를 맞추고 그 거래일 목록을 돌려준다 */
async function resetDateRange(): Promise<void> {
  const symbol = form.symbol
  const dates = (await candleRepository.findBySymbol(symbol)).map((candle) => candle.date)
  // 조회하는 사이 다른 심볼을 골랐으면 늦게 온 응답을 버린다
  if (form.symbol !== symbol || dates.length === 0) return
  pricedDays.value = dates
  form.startDate = dates[0]!
  form.endDate = dates.at(-1)!
  dataRange.value = { start: form.startDate, end: form.endDate }
}

function useWholeRange() {
  if (!dataRange.value) return
  form.startDate = dataRange.value.start
  form.endDate = dataRange.value.end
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
  form.capital = ''
  await resetDateRange()
  let shortened = false
  if (dataRange.value) {
    const period = clampPeriod(input.startDate ?? form.startDate, input.endDate ?? form.endDate, dataRange.value)
    form.startDate = period.startDate
    form.endDate = period.endDate
    shortened = period.shortened
  }
  // 링크의 시작 자금이 자동으로 정한 금액과 다르면 방문자가 정한 값이다. 그대로 쓰고 칸도 열어 보여 준다.
  if (input.capital && input.capital !== scenario.value.capital) {
    form.capital = input.capital
    if (capitalRef.value) capitalRef.value.open = true
  }
  await runBacktest({ stayInPlace: options?.stayInPlace ?? false, shortened })
}

async function runBacktest({ stayInPlace, shortened } = { stayInPlace: false, shortened: false }) {
  if (isRunning.value) return
  if (!canRun.value) {
    run.value = null
    problem.value = hasError('range') ? rangeProblem.value : t('backtest.invalidInput')
    return
  }

  const current = { ...scenario.value }
  isRunning.value = true
  run.value = null
  problem.value = null

  try {
    const candles = (await candleRepository.findBySymbol(current.symbol))
      .filter((candle) => candle.date >= current.startDate && candle.date <= current.endDate)
      .map(({ date, close }) => ({ date, close }))

    if (candles.length < MIN_SESSIONS) {
      problem.value = t('backtest.insufficientData', { count: candles.length, min: MIN_SESSIONS })
      return
    }

    const result = await runInWorker({
      initialCapital: current.capital,
      dcaAmount: current.dcaAmount,
      dcaInterval: current.interval,
      candles
    })
    run.value = { scenario: current, sessions: candles.map((candle) => candle.date), result, shortened }
    // 새로고침하거나 주소를 공유해도 같은 결과가 나오게 한다
    if (route.path === '/backtest') await router.replace({ query: scenarioToQuery(current) })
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

/* the answer reads as one sentence: what went in, then the boxed value it became */
.verdict {
  margin: var(--space-2) 0 var(--space-8);
}

.verdict p {
  margin: 0;
}

.verdict-lead {
  font-size: var(--text-xl);
  font-weight: 600;
  line-height: 1.4;
  text-wrap: balance;
}

.verdict .verdict-value {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--space-2) var(--space-4);
  margin: var(--space-3) 0;
  font-size: var(--text-lg);
  font-weight: 600;
}

.verdict-value strong {
  font-size: clamp(2rem, 1.4rem + 2.6vw, 3rem);
  line-height: 1.15;
  animation: box-draw 700ms var(--ease-out) both;
}

.verdict-won {
  color: var(--ink-2);
}

@keyframes box-draw {
  from {
    clip-path: inset(0 100% 0 0);
  }
  to {
    clip-path: inset(0 0 0 0);
  }
}

.shortened {
  margin: 0 0 var(--space-5);
  padding: var(--space-3) var(--space-4);
  border: 1.5px solid var(--red-pencil);
  color: var(--ink);
}

.compare-heading {
  margin-bottom: var(--space-2);
  font-size: var(--text-lg);
}

.results {
  scroll-margin-top: 5rem;
}

.verdict-basis {
  margin-bottom: var(--space-6);
}

.form-grid > .field {
  justify-content: flex-end;
}

.wide,
.field-note,
.period,
.advanced {
  grid-column: 1 / -1;
}

/* the one figure the visitor brings is the largest line of the form */
.amount :deep(input) {
  min-height: 56px;
  font-size: var(--text-xl);
  font-weight: 600;
}

.field-note {
  margin: 0;
  color: var(--ink-2);
  font-size: var(--text-xs);
}

.period {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-2) var(--space-4);
  margin: 0;
  padding: var(--space-4) 0 0;
  border: 0;
  border-top: 1px solid var(--rule);
}

.period legend {
  float: left;
  grid-column: 1 / -1;
  padding: 0;
  font-weight: 600;
}

.period .form-error {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2) var(--space-3);
}

.advanced {
  border-block: 1px solid var(--rule);
}

.advanced summary {
  min-height: 44px;
  padding: var(--space-3) 0;
  font-weight: 600;
  cursor: pointer;
}

.advanced[open] {
  padding-bottom: var(--space-4);
}

.advanced .field-note {
  margin-top: var(--space-2);
}

.schedule {
  margin: 0;
  color: var(--ink);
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

.inputs {
  display: grid;
  gap: var(--space-8);
}

.presets-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr));
  gap: var(--space-2);
}

.preset-card {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: var(--space-1) var(--space-3);
  text-align: left;
  padding: var(--space-3);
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
  font-size: var(--text-base);
  font-weight: 600;
  color: var(--ink);
}

.preset-desc {
  color: var(--ink-2);
  font-size: var(--text-xs);
  line-height: 1.45;
}

.preset-action {
  grid-area: 1 / 2 / span 2;
}

.preset-action svg {
  width: 18px;
  height: 18px;
}

/* two native date fields do not fit side by side */
@media (max-width: 359px) {
  .period {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 1080px) {
  .lab-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 560px) {
  .form-grid {
    gap: var(--space-4) var(--space-3);
  }

  .period {
    column-gap: var(--space-3);
  }

  .period input {
    padding-inline: var(--space-2);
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
