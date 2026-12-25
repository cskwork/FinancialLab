<!--
  AnswerStrip: the sheet's one highlighted answer with the figures it was worked out from beside it.
-->
<template>
  <section class="strip" :aria-labelledby="headingId">
    <div>
      <h2 :id="headingId" class="label">{{ label }}</h2>
      <p class="strip-value" :class="{ plain }" :style="{ '--chars': value.length }">
        <span :class="[plain ? '' : 'answer fig', { loss: negative }]">{{ value }}</span>
      </p>
    </div>
    <dl class="strip-parts">
      <div v-for="part in parts" :key="part.label">
        <dt>{{ part.label }}</dt>
        <dd class="fig">{{ part.value }}</dd>
      </div>
    </dl>
    <p class="strip-note" :class="{ loss: noteIsWarning }"><slot /></p>
  </section>
</template>

<script setup lang="ts">
import { useId } from 'vue'

defineProps<{
  label: string
  value: string
  parts: Array<{ label: string; value: string }>
  /** 숫자로 답할 수 없을 때: 강조 상자 없이 문장으로 보여준다 */
  plain?: boolean
  negative?: boolean
  noteIsWarning?: boolean
}>()

const headingId = useId()
</script>

<style scoped>
.strip {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: var(--space-4) var(--space-12);
  align-items: end;
  margin-bottom: var(--space-10);
  padding-bottom: var(--space-5);
  border-bottom: 2px solid var(--rule-strong);
}

.strip h2 {
  margin: 0 0 var(--space-2);
}

.strip-value {
  margin: 0;
  font-size: var(--text-3xl);
  font-weight: 600;
  line-height: 1.15;
}

.strip-value.plain {
  font-size: var(--text-xl);
}

.strip-value .loss {
  color: var(--red-pencil);
  background: none;
  border-color: var(--red-pencil);
  box-shadow: none;
}

.strip-parts {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(9.5rem, 1fr));
  gap: var(--space-4) var(--space-6);
  margin: 0;
}

.strip-parts dt {
  color: var(--ink-2);
  font-size: var(--text-xs);
}

.strip-parts dd {
  margin: 0;
  overflow-wrap: anywhere;
}

.strip-note {
  grid-column: 1 / -1;
  margin: 0;
  color: var(--ink-2);
}

.strip-note.loss {
  color: var(--red-pencil);
}

@media (max-width: 1000px) {
  .strip {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 720px) {
  .strip {
    margin-bottom: var(--space-8);
  }

  /* 긴 금액은 줄이 나뉘지 않으므로 화면 폭에 맞춰 글자를 줄인다 (글자 폭 약 0.65em, 상자 여백 0.6em) */
  .strip-value:not(.plain) {
    font-size: min(var(--text-3xl), calc((100vw - 2.5rem) / (0.65 * var(--chars) + 0.6)));
  }

  .strip-parts {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
