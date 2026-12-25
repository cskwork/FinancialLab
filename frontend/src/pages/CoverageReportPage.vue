<template>
  <div class="page">
    <TitleBlock :title="t('reports.coverageTitle')" :sheet="t('docs.sheet')" :sheet-label="t('common.appendix')">
      {{ t('reports.coverageSubtitle') }}
    </TitleBlock>
    <BackToDocs />

    <AnswerStrip
      :label="t('reports.linesCovered')"
      :value="percent(coverage.lines)"
      :parts="[
        { label: t('reports.lines'), value: ratio(coverage.lines) },
        { label: t('reports.branches'), value: `${ratio(coverage.branches)} (${percent(coverage.branches)})` },
        { label: t('reports.measuredOn'), value: formatSessionDay(coverage.ranOn, locale) }
      ]"
    >
      {{ t('reports.coverageNote') }}
    </AnswerStrip>

    <section class="block" aria-labelledby="packages-heading">
      <div class="block-head">
        <h2 id="packages-heading">{{ t('reports.packages') }}</h2>
        <p>{{ t('reports.packagesOrder') }}</p>
      </div>
      <div class="ledger-scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">{{ t('reports.package') }}</th>
              <th scope="col" class="num">{{ t('reports.lines') }}</th>
              <th scope="col" class="num">{{ t('reports.linesCovered') }}</th>
              <th scope="col" class="num">{{ t('reports.branches') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in packages" :key="item.name">
              <th scope="row">{{ item.name }}</th>
              <td class="num">{{ ratio(item.lines) }}</td>
              <td class="num">{{ percent(item.lines) }}</td>
              <td class="num">{{ item.branches.total ? ratio(item.branches) : t('reports.noBranches') }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
// 백엔드 JaCoCo 측정 결과 (scripts/build-reports.mjs가 만든다)
import { useI18n } from 'vue-i18n'
import TitleBlock from '@/components/pad/TitleBlock.vue'
import AnswerStrip from '@/components/pad/AnswerStrip.vue'
import BackToDocs from '@/components/docs/BackToDocs.vue'
import coverage from '@/reports/coverage.json'
import { formatNumber, formatSessionDay } from '@/utils/localeFormat'

interface Counter {
  covered: number
  total: number
}

const { t, locale } = useI18n()

const share = ({ covered, total }: Counter) => (total === 0 ? 1 : covered / total)
// 버림으로 표시해 다 덮지 못한 패키지가 100%로 보이지 않게 한다
const percent = (counter: Counter) => `${formatNumber(Math.floor(share(counter) * 1000) / 10, locale.value, 1)}%`
const ratio = ({ covered, total }: Counter) => `${covered} / ${total}`

const packages = coverage.packages.toSorted((a, b) => share(a.lines) - share(b.lines) || share(a.branches) - share(b.branches))
</script>

<style scoped>
tbody th {
  border-bottom: 1px solid var(--rule);
  font-family: var(--font-body);
  font-size: var(--text-base);
  font-weight: 500;
  letter-spacing: normal;
  text-transform: none;
  overflow-wrap: anywhere;
}

@media (max-width: 560px) {
  tr > :nth-child(2) {
    display: none;
  }
}
</style>
