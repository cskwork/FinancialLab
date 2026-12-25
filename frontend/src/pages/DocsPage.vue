<template>
  <div class="page">
    <TitleBlock :title="t('docs.title')" :sheet="t('docs.sheet')" :sheet-label="t('common.appendix')">
      {{ t('docs.subtitle') }}
    </TitleBlock>

    <section v-for="group in groups" :key="group.key" class="docs-group" :aria-labelledby="`docs-${group.key}`">
      <h2 :id="`docs-${group.key}`">{{ t(`docs.${group.key}Group`) }}</h2>
      <ul>
        <li v-for="doc in group.documents" :key="doc.href">
          <component :is="doc.icon" class="doc-icon" aria-hidden="true" />
          <div class="doc-text">
            <h3>
              <router-link v-if="doc.inApp" :to="doc.href">{{ t(`docs.${doc.key}Title`) }}</router-link>
              <a v-else :href="doc.href" target="_blank" rel="noopener">
                {{ t(`docs.${doc.key}Title`) }}
                <ExternalLink aria-hidden="true" />
                <span class="sr-only">{{ t('common.opensNewTab') }}</span>
              </a>
            </h3>
            <p>{{ t(`docs.${doc.key}Body`) }}</p>
          </div>
          <p v-if="doc.figure" class="doc-figure fig">{{ doc.figure }}</p>
        </li>
      </ul>
    </section>

    <p class="muted docs-note">{{ t('docs.reportsNote', { date: day(summary.ranOn) }) }}</p>
  </div>
</template>

<script setup lang="ts">
// 문서 허브: 계산 방법, API, 검증 보고서, 저장소 문서로 가는 목록
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { BookOpen, Braces, ClipboardCheck, ExternalLink, FileJson, Gauge, GitBranch, Network, Sigma, UserRound } from 'lucide-vue-next'
import TitleBlock from '@/components/pad/TitleBlock.vue'
import summary from '@/reports/summary.json'
import { formatNumber, formatSessionDay } from '@/utils/localeFormat'

const REPOSITORY = 'https://github.com/cskwork/FinancialLab/blob/main'

const { t, locale } = useI18n()

const day = (value: string) => formatSessionDay(value, locale.value)

// 제목과 설명은 docs.{key}Title/Body 키에서 가져온다
const groups = computed(() => [
  {
    key: 'learn',
    documents: [
      { key: 'methods', href: '/docs/methods', inApp: true, icon: Sigma, figure: '' },
      { key: 'guide', href: `${REPOSITORY}/docs/USER-GUIDE.md`, inApp: false, icon: UserRound, figure: '' }
    ]
  },
  {
    key: 'api',
    documents: [
      { key: 'playground', href: '/api-playground', inApp: true, icon: Braces, figure: '' },
      { key: 'openapi', href: '/docs/openapi.json', inApp: false, icon: FileJson, figure: '' },
      { key: 'javadoc', href: '/docs/apidocs/index.html', inApp: false, icon: BookOpen, figure: '' }
    ]
  },
  {
    key: 'evidence',
    documents: [
      {
        key: 'tests',
        href: '/docs/tests',
        inApp: true,
        icon: ClipboardCheck,
        figure: t('docs.testsFigure', { count: summary.backendTests + summary.frontendTests, failed: summary.failed })
      },
      {
        key: 'coverage',
        href: '/docs/coverage',
        inApp: true,
        icon: Gauge,
        figure: t('docs.coverageFigure', { percent: formatNumber((summary.lines.covered / summary.lines.total) * 100, locale.value, 1) })
      }
    ]
  },
  {
    key: 'design',
    documents: [
      { key: 'architecture', href: `${REPOSITORY}/docs/architecture.md`, inApp: false, icon: Network, figure: '' },
      { key: 'decisions', href: `${REPOSITORY}/docs/adr/README.md`, inApp: false, icon: GitBranch, figure: '' }
    ]
  }
])
</script>

<style scoped>
.docs-group {
  display: grid;
  grid-template-columns: 12rem minmax(0, 1fr);
  gap: var(--space-6);
  border-top: 2px solid var(--rule-strong);
}

.docs-group + .docs-group {
  margin-top: var(--space-8);
}

.docs-group h2 {
  padding-top: var(--space-5);
}

.docs-group ul {
  margin: 0;
  padding: 0;
  list-style: none;
}

.docs-group li {
  display: grid;
  grid-template-columns: 24px minmax(0, 1fr) auto;
  gap: var(--space-2) var(--space-4);
  align-items: baseline;
  padding: var(--space-5) 0;
}

.docs-group li + li {
  border-top: 1px solid var(--rule);
}

.doc-icon {
  width: 22px;
  height: 22px;
  align-self: start;
}

.doc-text h3 {
  margin: 0 0 var(--space-1);
  font-family: var(--font-body);
  font-size: var(--text-lg);
  font-weight: 600;
  letter-spacing: normal;
  text-transform: none;
}

.doc-text h3 a svg {
  width: 15px;
  height: 15px;
  vertical-align: -1px;
}

.doc-text p {
  margin: 0;
  max-width: var(--measure);
  color: var(--ink-2);
}

.doc-figure {
  margin: 0;
}

.docs-note {
  margin: var(--space-8) 0 0;
}

@media (max-width: 720px) {
  .docs-group {
    grid-template-columns: minmax(0, 1fr);
    gap: 0;
  }

  .docs-group li {
    grid-template-columns: 24px minmax(0, 1fr);
  }

  .doc-figure {
    grid-column: 2;
  }
}
</style>
