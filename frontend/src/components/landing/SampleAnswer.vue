<!--
  SampleAnswer: the first backtest example worked out on the cover, from the same sample prices and rules the lab uses.
  Shows nothing when the sample prices are missing.
-->
<template>
  <div v-if="example" class="sample-answer">
    <h3>{{ t('landing.exampleHeading', { symbol: example.scenario.symbol, amount: formatUsd(example.scenario.dcaAmount, locale, 0) }) }}</h3>
    <dl>
      <div>
        <dt>{{ t('landing.exampleMonthly') }}</dt>
        <dd class="fig">{{ formatUsd(example.comparison.dcaEndingValue, locale) }}</dd>
      </div>
      <div>
        <dt>{{ t('landing.exampleLump') }}</dt>
        <dd class="fig">{{ formatUsd(example.comparison.lumpSumEndingValue, locale) }}</dd>
      </div>
    </dl>
    <p>
      {{
        t('landing.exampleBasis', {
          capital: formatUsd(example.scenario.capital, locale, 0),
          start: formatSessionDay(example.scenario.startDate, locale),
          end: formatSessionDay(example.scenario.endDate, locale)
        })
      }}
      <button type="button" class="link" @click="emit('open', scenarioToQuery(example.scenario))">{{ t('landing.exampleOpen') }}</button>
    </p>
  </div>
</template>

<script setup lang="ts">
import { onMounted, shallowRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { candleRepository } from '@/services/db/repositories'
import { runBacktest, type BacktestResult } from '@/utils/backtest'
import { EXAMPLE_SCENARIOS, capitalForEveryPurchase, scenarioToQuery, type BacktestScenario } from '@/utils/backtestScenario'
import { formatSessionDay, formatUsd } from '@/utils/localeFormat'
import { logger } from '@/utils/logger'

const emit = defineEmits<{ open: [query: Record<string, string>] }>()

const { t, locale } = useI18n()
const example = shallowRef<{ scenario: BacktestScenario; comparison: BacktestResult['comparison'] } | null>(null)

onMounted(async () => {
  try {
    const { symbol, interval, dcaAmount } = EXAMPLE_SCENARIOS[0]
    const candles = await candleRepository.findBySymbol(symbol)
    const sessions = candles.map(({ date }) => date)
    if (sessions.length === 0) return
    const capital = capitalForEveryPurchase(sessions, interval, dcaAmount)
    example.value = {
      scenario: { symbol, interval, dcaAmount, capital, startDate: sessions[0]!, endDate: sessions.at(-1)! },
      comparison: runBacktest({ initialCapital: capital, dcaAmount, dcaInterval: interval, candles }).comparison
    }
  } catch (error) {
    logger.error('Could not work out the cover example', error)
  }
})
</script>

<style scoped>
.sample-answer {
  margin-bottom: var(--space-6);
}

h3 {
  margin-bottom: var(--space-3);
  font-size: var(--text-xl);
}

dl {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-4) var(--space-12);
  margin: 0 0 var(--space-3);
}

dt {
  color: var(--ink-2);
  font-size: var(--text-base);
}

dd {
  margin: 0;
  font-size: var(--text-3xl);
  line-height: 1.2;
}

p {
  margin: 0;
  color: var(--ink-2);
  font-size: var(--text-base);
}

.link {
  min-height: 44px;
  padding: 0 var(--space-1);
  color: var(--blue-pencil);
  font: inherit;
  text-decoration: underline;
  text-underline-offset: 0.2em;
  cursor: pointer;
}
</style>
