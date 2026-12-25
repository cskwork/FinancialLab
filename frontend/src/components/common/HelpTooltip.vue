<template>
  <span ref="wrapperRef" class="help-tooltip-wrapper">
    <button
      ref="triggerRef"
      type="button"
      class="help-trigger-btn"
      :aria-label="label || term || t('common.help')"
      :aria-expanded="isOpen"
      @click.stop="toggle"
      @keydown.escape="closeAndFocus"
    >
      <span class="help-icon-ring" aria-hidden="true">
        <HelpCircle class="help-icon" aria-hidden="true" />
      </span>
      <span class="sr-only">{{ label || term || t('common.help') }}</span>
    </button>

    <transition name="popover-fade">
      <div
        v-if="isOpen"
        ref="popoverRef"
        class="help-popover"
        :style="{ left: `${position.left}px`, top: `${position.top}px` }"
        role="tooltip"
        @click.stop
        @keydown.escape="closeAndFocus"
      >
        <div class="popover-head">
          <strong v-if="term" class="popover-term">{{ term }}</strong>
          <button
            type="button"
            class="popover-close-btn"
            :aria-label="t('common.close')"
            @click.stop="closeAndFocus"
          >
            <X class="close-icon" aria-hidden="true" />
          </button>
        </div>
        <p class="popover-body">{{ text }}</p>
        <p v-if="tip" class="popover-tip">
          <span class="tip-badge">TIP</span> {{ tip }}
        </p>
      </div>
    </transition>
  </span>
</template>

<script setup lang="ts">
import { nextTick, reactive, ref, watch, onMounted, onBeforeUnmount } from 'vue'
import { useI18n } from 'vue-i18n'
import { HelpCircle, X } from 'lucide-vue-next'
import { popoverPosition } from '@/utils/popoverPosition'

defineProps<{
  text: string
  term?: string
  tip?: string
  label?: string
}>()

const { t } = useI18n()
const isOpen = ref(false)
const wrapperRef = ref<HTMLElement | null>(null)
const triggerRef = ref<HTMLButtonElement | null>(null)
const popoverRef = ref<HTMLElement | null>(null)
const position = reactive({ left: 0, top: 0 })

function place() {
  if (!triggerRef.value || !popoverRef.value) return
  const { offsetWidth: width, offsetHeight: height } = popoverRef.value
  Object.assign(position, popoverPosition(
    triggerRef.value.getBoundingClientRect(),
    { width, height },
    { width: document.documentElement.clientWidth, height: window.innerHeight }
  ))
}

function follow(on: boolean) {
  const change = on ? 'addEventListener' : 'removeEventListener'
  // 가로로 스크롤되는 표 안에서도 물음표를 따라가도록 capture로 듣는다
  window[change]('scroll', place, { capture: true })
  window[change]('resize', place)
}

watch(isOpen, async (open) => {
  follow(open)
  if (!open) return
  await nextTick()
  place()
})

function toggle() {
  isOpen.value = !isOpen.value
}

function close() {
  isOpen.value = false
}

function closeAndFocus() {
  isOpen.value = false
  triggerRef.value?.focus()
}

function handleDocumentClick(event: MouseEvent) {
  if (wrapperRef.value && !wrapperRef.value.contains(event.target as Node)) {
    close()
  }
}

function handleDocumentKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && isOpen.value) {
    closeAndFocus()
  }
}

onMounted(() => {
  document.addEventListener('click', handleDocumentClick)
  document.addEventListener('keydown', handleDocumentKeydown)
})

onBeforeUnmount(() => {
  follow(false)
  document.removeEventListener('click', handleDocumentClick)
  document.removeEventListener('keydown', handleDocumentKeydown)
})
</script>

<style scoped>
.help-tooltip-wrapper {
  position: relative;
  display: inline-flex;
  align-items: center;
  vertical-align: middle;
  margin-left: 0.35rem;
  line-height: 1;
}

.help-trigger-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 44px;
  min-height: 44px;
  margin: -11px -10px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--ink-2);
  cursor: pointer;
}

.help-icon-ring {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.25rem;
  height: 1.25rem;
  border-radius: 50%;
  border: 1px solid var(--ink-3);
  background: var(--paper-raised);
  transition: color var(--dur-fast) var(--ease-out), border-color var(--dur-fast) var(--ease-out), background-color var(--dur-fast) var(--ease-out);
}

.help-trigger-btn:hover .help-icon-ring,
.help-trigger-btn:focus-visible .help-icon-ring {
  color: var(--ink);
  border-color: var(--ink);
  background: var(--highlight);
}

.help-trigger-btn:focus-visible {
  outline: 2px solid var(--focus);
  outline-offset: -4px;
}

.help-icon {
  width: 0.85rem;
  height: 0.85rem;
}

.help-popover {
  /* fixed: a scrolling ledger or the edge of a phone must not cut the explanation */
  position: fixed;
  z-index: 100;
  width: min(300px, calc(100vw - 24px));
  padding: var(--space-3) var(--space-4);
  background-color: var(--paper-raised);
  border: 1.5px solid var(--ink);
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.12);
  text-align: left;
  white-space: normal;
}

.popover-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  margin-bottom: var(--space-2);
  padding-bottom: var(--space-1);
  border-bottom: 1px solid var(--rule);
}

.popover-term {
  font-family: var(--font-label);
  font-size: var(--text-sm);
  font-weight: 700;
  color: var(--ink);
  letter-spacing: 0.02em;
}

.popover-close-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 44px;
  min-height: 44px;
  margin: -10px -10px -10px 0;
  padding: 0;
  color: var(--ink-3);
  cursor: pointer;
}

.popover-close-btn:hover {
  color: var(--ink);
}

.close-icon {
  width: 14px;
  height: 14px;
}

.popover-body {
  margin: 0;
  font-family: var(--font-body);
  font-size: var(--text-sm);
  font-weight: 400;
  line-height: 1.5;
  color: var(--ink);
}

.popover-tip {
  margin: var(--space-2) 0 0;
  padding-top: var(--space-2);
  border-top: 1px dashed var(--rule);
  font-family: var(--font-body);
  font-size: var(--text-xs);
  color: var(--ink-2);
  line-height: 1.45;
}

.tip-badge {
  display: inline-block;
  padding: 1px 6px;
  background-color: var(--highlight);
  color: var(--highlight-ink);
  font-family: var(--font-label);
  font-weight: 700;
  font-size: var(--text-xs);
  letter-spacing: 0.05em;
  margin-right: 4px;
}

.popover-fade-enter-active,
.popover-fade-leave-active {
  transition: opacity var(--dur-fast) var(--ease-out), transform var(--dur-fast) var(--ease-out);
}

.popover-fade-enter-from,
.popover-fade-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}
</style>
