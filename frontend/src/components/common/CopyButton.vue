<!--
  CopyButton: copies text and says so on the button itself. Falls back to a toast when the browser refuses.
-->
<template>
  <button type="button" class="btn btn--sm" @click="copy">
    <component :is="copied ? Check : Copy" aria-hidden="true" />
    <span aria-live="polite">{{ copied ? t('common.copied') : label }}</span>
  </button>
</template>

<script setup lang="ts">
import { onUnmounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Check, Copy } from 'lucide-vue-next'
import { useToast } from '@/composables/useToast'

const props = defineProps<{ label: string; text: string }>()

const { t } = useI18n()
const toast = useToast()
const copied = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined

async function copy() {
  try {
    await navigator.clipboard.writeText(props.text)
    copied.value = true
    clearTimeout(timer)
    timer = setTimeout(() => (copied.value = false), 2000)
  } catch {
    toast.error(t('common.copyFailed'))
  }
}

onUnmounted(() => clearTimeout(timer))
</script>
