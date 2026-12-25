<!--
  OperationReference: what the operation accepts and answers, read from the OpenAPI contract.
-->
<template>
  <div class="reference">
    <section v-if="fields.length > 0" aria-labelledby="fields-heading">
      <h3 id="fields-heading">{{ t('playground.fields') }}</h3>
      <dl class="rows">
        <div v-for="field in fields" :key="field.name">
          <dt class="fig">{{ field.name }}</dt>
          <dd>
            <span class="kind">{{ field.type }}<template v-if="field.required">, {{ t('playground.required') }}</template></span>
            {{ field.description }}
          </dd>
        </div>
      </dl>
    </section>

    <section aria-labelledby="responses-heading">
      <h3 id="responses-heading">{{ t('playground.possibleResponses') }}</h3>
      <dl class="rows">
        <div v-for="response in operation.responses" :key="response.status">
          <dt class="fig">{{ response.status }}</dt>
          <dd>{{ response.description }}</dd>
        </div>
      </dl>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { ApiOperation } from '@/utils/openApiSpec'

const props = defineProps<{ operation: ApiOperation }>()
const { t } = useI18n()

const fields = computed(() => [...props.operation.parameters, ...props.operation.bodyFields])
</script>

<style scoped>
.reference {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
  gap: var(--space-8);
  margin-top: var(--space-10);
}

.reference h3 {
  margin: 0;
  padding-bottom: var(--space-2);
  border-bottom: 2px solid var(--rule-strong);
}

.rows {
  margin: 0;
}

.rows > div {
  display: grid;
  grid-template-columns: minmax(0, 10rem) minmax(0, 1fr);
  gap: var(--space-1) var(--space-4);
  padding: var(--space-2) 0;
  border-bottom: 1px solid var(--rule);
}

.rows dt {
  overflow-wrap: anywhere;
}

.rows dd {
  margin: 0;
  color: var(--ink-2);
}

.kind {
  display: block;
  color: var(--ink);
  overflow-wrap: anywhere;
}
</style>
