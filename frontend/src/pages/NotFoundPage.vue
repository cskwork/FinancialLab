<template>
  <div class="page">
    <TitleBlock :title="t('notFound.title')" sheet="404" />
    <EmptySheet>
      {{ t('notFound.body', { path: route.path }) }}
      <template #action>
        <ul class="ways">
          <li v-for="way in ways" :key="way.to"><router-link :to="way.to">{{ t(way.label) }}</router-link></li>
        </ul>
      </template>
    </EmptySheet>
  </div>
</template>

<script setup lang="ts">
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import TitleBlock from '@/components/pad/TitleBlock.vue'
import EmptySheet from '@/components/pad/EmptySheet.vue'

const route = useRoute()
const { t } = useI18n()

const ways = [
  { to: '/dashboard', label: 'nav.dashboard' },
  { to: '/backtest', label: 'nav.backtestLab' },
  { to: '/docs', label: 'docs.title' },
  { to: '/', label: 'notFound.cover' }
]
</script>

<style scoped>
.ways {
  display: flex;
  flex-wrap: wrap;
  gap: 0 var(--space-6);
  margin: 0;
  padding: 0;
  list-style: none;
}

.ways a {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
}
</style>
