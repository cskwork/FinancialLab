<!--
  PerformanceOverview: the dashboard's answer (total value) with the working beside it:
  cost, unrealized and realized P&L add up to the total, and the chart shows how it got there.
-->
<template>
  <section class="block overview" aria-labelledby="summary-heading">
    <div class="working">
      <h2 id="summary-heading">
        {{ t('dashboard.totalValue') }}
        <HelpTooltip :text="t('terms.marketValue')" :term="t('dashboard.totalValue')" />
      </h2>
      <p class="total-value fig"><span class="answer">{{ totalValue === null ? '--' : formatUsd(totalValue, locale) }}</span></p>
      <i18n-t v-if="cash !== null" scope="global" keypath="performance.cashApart" tag="p" class="cash-apart">
        <template #amount><router-link to="/transactions" class="fig">{{ formatUsd(cash, locale) }}</router-link></template>
      </i18n-t>

      <dl v-if="report" class="sum">
        <div>
          <dt>{{ t('performance.costBasis') }}</dt>
          <dd class="fig">{{ formatUsd(report.costBasis, locale) }}</dd>
        </div>
        <div>
          <dt>
            {{ t('dashboard.unrealizedPnL') }}
            <HelpTooltip :text="t('terms.unrealizedPnL')" :term="t('dashboard.unrealizedPnL')" />
          </dt>
          <dd class="fig" :class="{ negative: report.unrealizedPnL < 0 }">{{ formatSignedUsd(report.unrealizedPnL, locale) }}</dd>
        </div>
        <div>
          <dt>
            {{ t('performance.realizedPnL') }}
            <HelpTooltip :text="t('terms.realizedPnL')" :term="t('performance.realizedPnL')" />
          </dt>
          <dd class="fig" :class="{ negative: report.realizedPnL < 0 }">{{ formatSignedUsd(report.realizedPnL, locale) }}</dd>
        </div>
        <div class="sum-total">
          <dt>{{ t('performance.totalPnL') }}</dt>
          <dd class="fig" :class="{ negative: report.totalPnL < 0 }">
            {{ formatSignedUsd(report.totalPnL, locale) }}
            <span class="sum-pct">{{ t('performance.returnOnPurchases', { percent: formatSignedPercent(report.returnOnPurchases, locale) }) }}</span>
          </dd>
        </div>
      </dl>
    </div>

    <div class="history">
      <SessionChart
        v-if="report"
        :dates="dates"
        :series="series"
        :markers="markers"
        :label="t('performance.chartLabel')"
        band
      >
        <template #readout="{ index }">
          <span class="readout-pnl">
            {{ t('performance.totalPnL') }}
            <strong class="fig" :class="{ negative: (report.points[index]?.totalPnL ?? 0) < 0 }">
              {{ formatSignedUsd(report.points[index]?.totalPnL ?? 0, locale) }}
            </strong>
          </span>
          <span v-if="lastPriceDay && (dates[index] ?? '') > lastPriceDay" class="readout-stale">
            {{ t('performance.valuedAt', { date: formatSessionDay(lastPriceDay, locale) }) }}
          </span>
        </template>
        <template #caption>
          <span class="mark-key"><svg viewBox="0 0 10 9" aria-hidden="true"><path d="M0 9h10L5 0Z" /></svg>{{ t('performance.buyMark') }}</span>
          <span class="mark-key sell"><svg viewBox="0 0 10 9" aria-hidden="true"><path d="M0 0h10L5 9Z" /></svg>{{ t('performance.sellMark') }}</span>
          <span>{{ t('performance.chartCaption') }}</span>
        </template>
      </SessionChart>
      <p v-else-if="status === 'incomplete'" class="history-note" role="status">{{ t('performance.incomplete') }}</p>
      <p v-else-if="status === 'failed'" class="history-note" role="alert">{{ t('performance.failed') }}</p>
      <p v-else-if="status === 'ready'" class="history-note">{{ t('dashboard.noHoldings') }}</p>
      <LoadingSpinner v-else :message="t('dashboard.loadingPortfolio')" />
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import HelpTooltip from '@/components/common/HelpTooltip.vue'
import LoadingSpinner from '@/components/common/LoadingSpinner.vue'
import SessionChart, { type ChartMarker, type ChartSeries } from '@/components/charts/SessionChart.vue'
import type { PerformanceStatus } from '@/stores/analyticsStore'
import { formatSessionDay, formatSignedPercent, formatSignedUsd, formatUsd } from '@/utils/localeFormat'
import type { PerformanceReport } from '@/utils/portfolioPerformance'

const props = defineProps<{
  report: PerformanceReport | null
  status: PerformanceStatus
  /** 계산하지 못했으면 null */
  totalValue: number | null
  /** 원장에 남은 현금. 입출금 금액을 기록하지 않았으면 null */
  cash: number | null
}>()

const { t, locale } = useI18n()

const dates = computed(() => props.report?.points.map((point) => point.date) ?? [])

/** 평가에 쓴 가장 최근 샘플 종가의 날짜. 이 뒤의 거래는 실제 그날의 가치가 아니다. */
const lastPriceDay = computed(() => [...(props.report?.lastCloses.values() ?? [])].map(({ date }) => date).sort().at(-1))

const series = computed<ChartSeries[]>(() => {
  const points = props.report?.points ?? []
  return [
    { label: t('dashboard.marketValue'), tone: 'primary', values: points.map((point) => point.marketValue) },
    { label: t('performance.costBasis'), tone: 'dashed', values: points.map((point) => point.costBasis) }
  ]
})

const markers = computed<ChartMarker[]>(() =>
  (props.report?.points ?? []).flatMap((point, index) => [
    ...(point.bought ? [{ index, kind: 'buy' as const }] : []),
    ...(point.sold ? [{ index, kind: 'sell' as const }] : [])
  ])
)
</script>

<style scoped>
.overview {
  display: grid;
  grid-template-columns: minmax(0, 4fr) minmax(0, 8fr);
  gap: var(--space-8) var(--space-10);
  align-items: start;
}

.total-value {
  margin: var(--space-3) 0 var(--space-3);
  font-size: clamp(1.75rem, 1.2rem + 1.6vw, 2.5rem);
  font-weight: 600;
  line-height: 1.1;
}

.cash-apart {
  margin: 0 0 var(--space-3);
  color: var(--ink-2);
}

.sum {
  margin: 0;
}

.sum > div {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: baseline;
  gap: 0 var(--space-4);
  padding: var(--space-3) 0;
  border-bottom: 1px solid var(--rule);
}

.sum > div:has(+ .sum-total) {
  border-bottom: 0;
}

.sum dt {
  color: var(--ink-2);
}

.sum dd {
  margin: 0;
  font-size: var(--text-lg);
}

.sum > .sum-total {
  border-top: 3px double var(--rule-strong);
  border-bottom: 0;
}

.sum-total dt {
  color: var(--ink);
  font-weight: 600;
}

.sum-total dd {
  text-align: right;
  font-weight: 600;
}

.sum-pct {
  display: block;
  font-family: var(--font-body);
  font-size: var(--text-xs);
  font-weight: 400;
  color: var(--ink-2);
}

.history-note {
  padding: var(--space-6) 0;
  color: var(--ink-2);
}

.readout-pnl {
  display: inline-flex;
  align-items: baseline;
  gap: var(--space-2);
}

.readout-pnl strong {
  font-weight: 600;
}

.readout-pnl strong:not(.negative) {
  color: var(--ink);
}

.readout-stale {
  color: var(--ink);
}

.mark-key {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  margin-right: var(--space-4);
}

.mark-key svg {
  width: 10px;
  height: 9px;
  fill: var(--ink);
}

.mark-key.sell svg {
  fill: var(--red-pencil);
}

@media (max-width: 1080px) {
  .overview {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
