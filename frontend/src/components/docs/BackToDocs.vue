<!--
  BackToDocs: the way back from one document to the list of documents.
-->
<template>
  <p class="back">
    <router-link to="/docs"><ArrowLeft aria-hidden="true" />{{ t('docs.back') }}</router-link>
  </p>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ArrowLeft } from 'lucide-vue-next'

const { t } = useI18n()
</script>

<style scoped>
.back {
  margin: calc(-1 * var(--space-6)) 0 var(--space-6);
}

.back a {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  min-height: 44px;
}

.back svg {
  width: 16px;
  height: 16px;
}
</style>
