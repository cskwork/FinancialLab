<template>
  <div class="page">
    <TitleBlock :title="t('methods.title')" :sheet="t('docs.sheet')" :sheet-label="t('common.appendix')">
      {{ t('methods.subtitle') }}
    </TitleBlock>
    <BackToDocs />

    <section class="method" aria-labelledby="fifo">
      <div class="rule">
        <h2 id="fifo">{{ t('methods.fifoTitle') }}</h2>
        <p>{{ t('methods.fifoRule') }}</p>
        <p>{{ t('methods.fifoFees') }}</p>
        <p>
          <a href="https://www.irs.gov/publications/p550" target="_blank" rel="noopener">{{ t('methods.fifoSource') }}<span class="sr-only">{{ t('common.opensNewTab') }}</span></a>
        </p>
      </div>
      <div class="work">
        <div class="inputs trio">
          <fieldset v-for="trade in tradeInputs" :key="trade.qty">
            <legend>{{ t(trade.label) }}</legend>
            <div class="field">
              <label :for="trade.qty">{{ t('methods.shares') }}</label>
              <input :id="trade.qty" v-model.number="sale[trade.qty]" type="number" inputmode="decimal" min="0" step="any" />
            </div>
            <div class="field">
              <label :for="trade.price">{{ t('methods.price') }}</label>
              <input :id="trade.price" v-model.number="sale[trade.price]" type="number" inputmode="decimal" min="0" step="any" />
            </div>
          </fieldset>
        </div>
        <div aria-live="polite">
          <template v-if="soldLots">
            <ol class="lines">
              <li v-for="(lot, i) in soldLots.sale.matches" :key="i">
                {{ t('methods.lotLine', { qty: shares(lot.qty), price: usd(lot.unitCost), total: usd(lot.qty * lot.unitCost) }) }}
              </li>
              <li>{{ t('methods.proceedsLine', { qty: shares(sale.sellQty), price: usd(sale.sellPrice), total: usd(soldLots.sale.proceeds) }) }}</li>
            </ol>
            <p class="result">
              {{ t('methods.realized') }}
              <strong class="fig" :class="{ loss: soldLots.sale.realizedPnL < 0 }">{{ formatSignedUsd(soldLots.sale.realizedPnL, locale) }}</strong>
            </p>
            <p class="muted">
              {{ soldLots.sharesLeft > 0 ? t('methods.left', { qty: shares(soldLots.sharesLeft), price: usd(soldLots.averageCostLeft) }) : t('methods.nothingLeft') }}
            </p>
          </template>
          <p v-else class="loss">{{ t('methods.fifoInvalid') }}</p>
        </div>
      </div>
    </section>

    <section class="method" aria-labelledby="risk">
      <div class="rule">
        <h2 id="risk">{{ t('methods.riskTitle') }}</h2>
        <dl>
          <div v-for="term in ['volatility', 'sharpe', 'drawdown']" :key="term">
            <dt>{{ t(`methods.${term}`) }}</dt>
            <dd>{{ t(`methods.${term}Rule`) }}</dd>
          </div>
        </dl>
        <p>
          <a href="https://web.stanford.edu/~wfsharpe/art/sr/sr.htm" target="_blank" rel="noopener">{{ t('methods.riskSource') }}<span class="sr-only">{{ t('common.opensNewTab') }}</span></a>
        </p>
      </div>
      <div class="work">
        <div class="inputs six">
          <div v-for="(_, i) in values" :key="i" class="field">
            <label :for="`value-${i}`">{{ t('methods.closeOf', { day: i + 1 }) }}</label>
            <input :id="`value-${i}`" v-model.number="values[i]" type="number" inputmode="decimal" min="0" step="any" />
          </div>
        </div>
        <div aria-live="polite">
          <template v-if="risk">
            <p class="muted">{{ t('methods.changes', { list: risk.changes.map((change) => formatSignedPercent(change, locale)).join(', ') }) }}</p>
            <dl class="figures">
              <div><dt>{{ t('methods.volatility') }}</dt><dd class="fig">{{ formatNumber(risk.volatility, locale) }}%</dd></div>
              <div><dt>{{ t('methods.sharpe') }}</dt><dd class="fig">{{ formatNumber(risk.sharpeRatio, locale) }}</dd></div>
              <div><dt>{{ t('methods.drawdown') }}</dt><dd class="fig">{{ formatNumber(risk.maxDrawdown, locale) }}%</dd></div>
            </dl>
            <p class="muted">{{ t('methods.riskCaution') }}</p>
          </template>
          <p v-else class="loss">{{ t('methods.positiveOnly') }}</p>
        </div>
      </div>
    </section>

    <section class="method" aria-labelledby="split">
      <div class="rule">
        <h2 id="split">{{ t('methods.splitTitle') }}</h2>
        <p>{{ t('methods.splitRule') }}</p>
        <p>{{ t('methods.splitWhy') }}</p>
        <p><router-link to="/backtest">{{ t('methods.splitTry') }}</router-link></p>
      </div>
      <div class="work">
        <div class="inputs six">
          <div v-for="(_, i) in prices" :key="i" class="field">
            <label :for="`price-${i}`">{{ t('methods.priceOf', { month: i + 1 }) }}</label>
            <input :id="`price-${i}`" v-model.number="prices[i]" type="number" inputmode="decimal" min="0" step="any" />
          </div>
        </div>
        <div aria-live="polite">
          <template v-if="split">
            <ol class="lines">
              <li>{{ t('methods.lumpLine', { capital: usd(split.comparison.startingCapital), shares: shares4(split.lumpSumStrategy.totalShares), value: usd(split.lumpSumStrategy.endingValue) }) }}</li>
              <li>{{ t('methods.splitLine', { amount: usd(MONTHLY), count: prices.length, shares: shares4(split.dcaStrategy.totalShares), value: usd(split.dcaStrategy.endingValue) }) }}</li>
            </ol>
            <p class="result">
              {{ t(`methods.${split.comparison.winner}`) }}
              <strong v-if="split.comparison.winner !== 'TIE'" class="fig">{{ usd(Math.abs(split.comparison.dcaDifference)) }}</strong>
            </p>
          </template>
          <p v-else class="loss">{{ t('methods.positiveOnly') }}</p>
        </div>
      </div>
    </section>

    <section class="method" aria-labelledby="limits">
      <div class="rule">
        <h2 id="limits">{{ t('methods.limitsTitle') }}</h2>
      </div>
      <ul class="work limits">
        <li v-for="limit in ['limitPrices', 'limitCosts', 'limitSessions', 'limitAdvice']" :key="limit">{{ t(`methods.${limit}`) }}</li>
      </ul>
    </section>
  </div>
</template>

<script setup lang="ts">
// 계산 방법: 규칙 옆에서 숫자를 바꾸면 앱과 같은 계산기가 다시 푼다
import { computed, reactive } from 'vue'
import { useI18n } from 'vue-i18n'
import TitleBlock from '@/components/pad/TitleBlock.vue'
import BackToDocs from '@/components/docs/BackToDocs.vue'
import { formatNumber, formatShares, formatSignedPercent, formatSignedUsd, formatUsd } from '@/utils/localeFormat'
import { workRisk, workSale, workSplitBuying, type SaleInputs } from '@/utils/workedExamples'

const MONTHLY = 100

const { t, locale } = useI18n()

const tradeInputs = [
  { label: 'methods.firstBuy', qty: 'firstQty', price: 'firstPrice' },
  { label: 'methods.secondBuy', qty: 'secondQty', price: 'secondPrice' },
  { label: 'methods.sell', qty: 'sellQty', price: 'sellPrice' }
] as const

const sale = reactive<SaleInputs>({ firstQty: 10, firstPrice: 100, secondQty: 10, secondPrice: 120, sellQty: 15, sellPrice: 130 })
const values = reactive([100, 102, 101, 105, 98, 103])
const prices = reactive([100, 90, 80, 95, 100, 105])

const soldLots = computed(() => workSale(sale))
const risk = computed(() => workRisk([...values]))
const split = computed(() => workSplitBuying([...prices], MONTHLY))

const usd = (value: number) => formatUsd(value, locale.value)
const shares = (value: number) => formatShares(value, locale.value)
const shares4 = (value: number) => formatNumber(value, locale.value, 4)
</script>

<style scoped>
.method {
  display: grid;
  grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
  gap: var(--space-6) var(--space-12);
  padding: var(--space-6) 0 var(--space-10);
  border-top: 2px solid var(--rule-strong);
}

.rule h2 {
  margin-bottom: var(--space-4);
}

.rule p,
.rule dd {
  margin: 0 0 var(--space-3);
  max-width: var(--measure);
}

.rule dl {
  margin: 0;
}

.rule dt {
  font-weight: 600;
}

.rule dd {
  color: var(--ink-2);
}

.inputs {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--space-4);
  margin-bottom: var(--space-5);
}

fieldset {
  display: grid;
  gap: var(--space-3);
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
}

legend {
  margin-bottom: var(--space-2);
  font-weight: 600;
}

.lines {
  margin: 0 0 var(--space-4);
  padding: 0;
  list-style: none;
}

.lines li {
  padding: var(--space-2) 0;
  border-bottom: 1px solid var(--rule);
}

.result {
  margin: 0 0 var(--space-2);
  font-size: var(--text-lg);
}

.figures {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--space-4);
  margin: 0 0 var(--space-4);
}

.figures dt {
  color: var(--ink-2);
  font-size: var(--text-sm);
}

.figures dd {
  margin: 0;
  font-weight: 600;
}

.limits {
  margin: 0;
  padding-left: var(--space-5);
}

.limits li {
  max-width: var(--measure);
}

.limits li + li {
  margin-top: var(--space-3);
}

@media (max-width: 900px) {
  .method {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 480px) {
  .trio {
    grid-template-columns: minmax(0, 1fr);
  }

  .trio fieldset {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .trio legend {
    grid-column: 1 / -1;
  }
}
</style>
