<template>
  <div class="page">
    <TitleBlock :title="t('reports.testsTitle')" :sheet="t('docs.sheet')" :sheet-label="t('common.appendix')">
      {{ t('reports.testsSubtitle') }}
    </TitleBlock>
    <BackToDocs />

    <AnswerStrip
      :label="t('reports.passed')"
      :value="t('reports.passedOf', { passed: total - failed - skipped, total })"
      :negative="failed > 0"
      :parts="[
        { label: t('reports.failed'), value: String(failed) },
        { label: t('reports.skipped'), value: String(skipped) },
        { label: t('reports.suites'), value: String(tests.backend.suites.length + tests.frontend.suites.length) }
      ]"
    >
      {{ t('reports.snapshot') }}
    </AnswerStrip>

    <div class="field find">
      <label for="test-filter">{{ t('reports.filter') }}</label>
      <input id="test-filter" v-model.trim="filter" type="search" autocomplete="off" :placeholder="t('reports.filterExample')" />
    </div>
    <p class="match-count" role="status">{{ filter ? t('reports.matches', { count: matchCount }) : '' }}</p>

    <section v-for="run in runs" :key="run.key" class="block" :aria-labelledby="`run-${run.key}`">
      <div class="block-head">
        <h2 :id="`run-${run.key}`">{{ t(`reports.${run.key}`) }}</h2>
        <p>
          {{ t('reports.ran', { count: run.total, date: formatSessionDay(run.ranOn, locale) }) }}
          <code>{{ run.command }}</code>
        </p>
      </div>
      <p v-if="run.suites.length === 0" class="muted">{{ t('reports.noMatch', { text: filter }) }}</p>
      <details v-for="suite in run.suites" :key="suite.name" :open="Boolean(filter) || undefined">
        <summary>
          <!-- 좁은 화면에서 점과 빗금 뒤에서만 줄을 바꾼다 -->
          <span class="suite-name"><template v-for="(part, i) in suite.name.split(/(?<=[./])/)" :key="i">{{ part }}<wbr /></template></span>
          <span class="fig" :class="{ loss: suite.failed > 0 }">{{
            suite.failed > 0 ? t('reports.suiteFailed', { count: suite.failed }) : suite.cases.length
          }}</span>
        </summary>
        <ul>
          <li v-for="(name, i) in suite.cases" :key="i">{{ name }}</li>
        </ul>
      </details>
    </section>
  </div>
</template>

<script setup lang="ts">
// 마지막으로 만든 테스트 실행 기록 (scripts/build-reports.mjs가 만든다)
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import TitleBlock from '@/components/pad/TitleBlock.vue'
import AnswerStrip from '@/components/pad/AnswerStrip.vue'
import BackToDocs from '@/components/docs/BackToDocs.vue'
import tests from '@/reports/tests.json'
import { formatSessionDay } from '@/utils/localeFormat'

const { t, locale } = useI18n()

const filter = ref('')
const total = tests.backend.total + tests.frontend.total
const failed = tests.backend.failed + tests.frontend.failed
const skipped = tests.backend.skipped + tests.frontend.skipped

/** 묶음 이름이 맞으면 전부, 아니면 문구가 맞는 테스트만 남긴다 */
const runs = computed(() => {
  const needle = filter.value.toLowerCase()
  return (['backend', 'frontend'] as const).map((key) => ({
    ...tests[key],
    key,
    suites: tests[key].suites
      .map((suite) => ({
        ...suite,
        cases: suite.name.toLowerCase().includes(needle) ? suite.cases : suite.cases.filter((name) => name.toLowerCase().includes(needle))
      }))
      .filter(({ cases }) => cases.length > 0)
  }))
})
const matchCount = computed(() => runs.value.flatMap(({ suites }) => suites).reduce((count, { cases }) => count + cases.length, 0))
</script>

<style scoped>
.find {
  max-width: 28rem;
}

.match-count {
  min-height: 1.6em;
  margin: var(--space-2) 0 var(--space-6);
  color: var(--ink-2);
}

details {
  border-bottom: 1px solid var(--rule);
}

summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-4);
  min-height: 44px;
  cursor: pointer;
}

summary:hover {
  background-color: var(--paper-sunk);
}

.suite-name {
  min-width: 0;
  font-weight: 600;
  overflow-wrap: anywhere;
}

ul {
  margin: 0 0 var(--space-4);
  padding-left: var(--space-6);
  color: var(--ink-2);
}

li {
  overflow-wrap: anywhere;
  max-width: 90ch;
}
</style>
