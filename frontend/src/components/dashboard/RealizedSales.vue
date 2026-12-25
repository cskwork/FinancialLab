<!--
  RealizedSales: every sale with its FIFO working: net proceeds, the lots it used up, and the result.
-->
<template>
  <section class="block" aria-labelledby="sales-heading">
    <div class="block-head">
      <h2 id="sales-heading">
        {{ t('performance.salesHeading') }}
        <HelpTooltip :text="t('terms.fifo')" term="FIFO" :tip="t('terms.fifoTip')" />
      </h2>
    </div>
    <p v-if="sales.length === 0" class="none">{{ t('performance.noSales') }}</p>
    <p v-else class="none sale-dates">{{ t('performance.salesDates') }}</p>
    <ol v-if="sales.length > 0" class="sales">
      <li v-for="(sale, i) in visible" :key="i" class="sale">
        <div class="sale-head">
          <strong>{{ sale.symbol }}</strong>
          <span class="fig">{{ formatShares(sale.qtyBuy, locale) }} {{ t('dashboard.sharesUnit') }}</span>
          <span class="fig sale-date">{{ day(sale.soldAt) }}</span>
        </div>
        <dl class="sale-working">
          <div>
            <dt>{{ t('performance.netProceeds') }}</dt>
            <dd class="fig">{{ formatUsd(sale.proceeds, locale) }}</dd>
          </div>
          <div v-for="(lot, j) in sale.lots" :key="j">
            <dt>
              {{ t('performance.lotUsed', { date: day(lot.purchaseDate) }) }}
              <span class="fig">{{ formatShares(lot.qty, locale) }} × {{ formatUnitCost(lot.unitCost, locale) }}</span>
            </dt>
            <dd class="fig">− {{ formatUsd(lot.cost, locale) }}</dd>
          </div>
          <div class="sale-sum">
            <dt>{{ t('performance.realizedPnL') }}</dt>
            <dd class="fig" :class="{ negative: sale.realizedPnL < 0 }">{{ formatSignedUsd(sale.realizedPnL, locale) }}</dd>
          </div>
        </dl>
      </li>
    </ol>
    <button v-if="sales.length > PAGE" type="button" class="btn btn--sm" :aria-expanded="showAll" @click="showAll = !showAll">
      {{ showAll ? t('performance.showFewer') : t('performance.showAllSales', { count: sales.length }) }}
    </button>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import HelpTooltip from '@/components/common/HelpTooltip.vue'
import type { SaleRecord } from '@/utils/fifoCalculator'
import { formatSessionDay, formatShares, formatSignedUsd, formatUnitCost, formatUsd } from '@/utils/localeFormat'
import { saleWorking } from '@/utils/saleWorking'

const PAGE = 4

const props = defineProps<{ sales: SaleRecord[] }>()
const { t, locale } = useI18n()

const showAll = ref(false)
const visible = computed(() =>
  (showAll.value ? props.sales : props.sales.slice(0, PAGE)).map((sale) => ({ ...sale, ...saleWorking(sale) }))
)

// 차트의 매도 표시와 같은 날짜(UTC 거래일)를 쓴다
function day(date: Date): string {
  return formatSessionDay(date.toISOString().slice(0, 10), locale.value)
}
</script>

<style scoped>
.none {
  margin: 0;
  color: var(--ink-2);
}

.sale-dates {
  font-size: var(--text-xs);
}

.sales {
  list-style: none;
}

.sale {
  padding: var(--space-3) 0 var(--space-4);
  border-bottom: 1px solid var(--rule);
}

.sale + .sale {
  padding-top: var(--space-4);
}

.sale-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--space-1) var(--space-3);
}

.sale-date {
  color: var(--ink-2);
  font-size: var(--text-xs);
}

.sale-working {
  margin: var(--space-2) 0 0;
  color: var(--ink-2);
  font-size: var(--text-xs);
}

.sale-working > div {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 0 var(--space-4);
  padding: 2px 0;
}

.sale-working dd {
  margin: 0 0 0 auto;
}

/* the subtraction, ruled off like any other sum on the pad */
.sale-working > .sale-sum {
  align-items: baseline;
  margin-top: var(--space-1);
  padding-top: var(--space-1);
  border-top: 1px solid var(--ink-3);
  color: var(--ink);
}

.sale-sum dd {
  font-size: var(--text-lg);
  font-weight: 600;
}

.btn {
  margin-top: var(--space-4);
}
</style>
