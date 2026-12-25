<!--
  ConfirmStrip: asks again in the row itself before something is deleted.
  Opens with the focus on the safe answer. The parent decides where the focus goes afterwards.
-->
<template>
  <div class="confirm-strip" role="group" :aria-labelledby="messageId" @keydown.esc="emit('cancel')">
    <p :id="messageId">{{ message }}</p>
    <div class="confirm-actions">
      <button type="button" class="btn btn--danger" :disabled="busy" @click="emit('confirm')">{{ confirmLabel ?? t('common.delete') }}</button>
      <button ref="keepRef" type="button" class="btn btn--quiet" @click="emit('cancel')">{{ t('common.keep') }}</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref, useId } from 'vue'
import { useI18n } from 'vue-i18n'

defineProps<{ message: string; confirmLabel?: string; busy?: boolean }>()
const emit = defineEmits<{ confirm: []; cancel: [] }>()

const { t } = useI18n()
const messageId = useId()
const keepRef = ref<HTMLButtonElement | null>(null)

onMounted(() => keepRef.value?.focus())
</script>

<style scoped>
.confirm-strip {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2) var(--space-6);
  font-family: var(--font-body);
}

.confirm-strip p {
  flex: 1 1 18rem;
  margin: 0;
  font-size: var(--text-base);
  overflow-wrap: anywhere;
}

.confirm-actions {
  display: flex;
  gap: var(--space-2);
}
</style>
