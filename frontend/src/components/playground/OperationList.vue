<!--
  OperationList: the contract's operations grouped by resource. Phones get one native select instead of twenty rows.
-->
<template>
  <nav :aria-label="t('playground.endpoints')">
    <div class="field op-select">
      <label for="operation">{{ t('playground.chooseOperation') }}</label>
      <select id="operation" :value="selected?.operationId" @change="pick(($event.target as HTMLSelectElement).value)">
        <optgroup v-for="group in groups" :key="group.tag" :label="group.tag">
          <option v-for="operation in group.operations" :key="operation.operationId" :value="operation.operationId">
            {{ operation.method }} {{ summaryOf(operation) }}
          </option>
        </optgroup>
      </select>
    </div>

    <div v-for="group in groups" :key="group.tag" class="group">
      <h2 class="label">{{ group.tag }}</h2>
      <ul>
        <li v-for="operation in group.operations" :key="operation.operationId">
          <button
            type="button"
            class="endpoint"
            :aria-current="selected?.operationId === operation.operationId ? 'true' : undefined"
            @click="emit('select', operation)"
          >
            <span class="method" :class="operation.method.toLowerCase()">{{ operation.method }}</span>
            <span>{{ summaryOf(operation) }}</span>
          </button>
        </li>
      </ul>
    </div>
  </nav>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { ApiOperation } from '@/utils/openApiSpec'

const props = defineProps<{
  operations: ApiOperation[]
  selected: ApiOperation | null
  summaryOf: (operation: ApiOperation) => string
}>()
const emit = defineEmits<{ select: [operation: ApiOperation] }>()

const { t } = useI18n()

const groups = computed(() =>
  [...new Set(props.operations.map(({ tag }) => tag))].map((tag) => ({
    tag,
    operations: props.operations.filter((operation) => operation.tag === tag)
  }))
)

function pick(operationId: string) {
  const operation = props.operations.find((candidate) => candidate.operationId === operationId)
  if (operation) emit('select', operation)
}
</script>

<style scoped>
.op-select {
  display: none;
}

.group + .group {
  margin-top: var(--space-5);
}

.group h2 {
  margin: 0 0 var(--space-1);
}

.group ul {
  list-style: none;
}

.endpoint {
  display: grid;
  grid-template-columns: 3.75rem minmax(0, 1fr);
  gap: var(--space-2);
  align-items: baseline;
  width: 100%;
  min-height: 40px;
  padding: var(--space-2);
  text-align: left;
  border-bottom: 1px solid var(--rule);
}

.endpoint:hover {
  background-color: var(--paper-sunk);
}

.endpoint[aria-current='true'] {
  background-color: var(--ink);
  color: var(--paper);
}

.endpoint[aria-current='true'] .method {
  color: inherit;
}

.method {
  font-family: var(--font-label);
  font-weight: 700;
  letter-spacing: var(--tracking-label);
}

.method.get {
  color: var(--blue-pencil);
}

.method.delete {
  color: var(--red-pencil);
}

@media (max-width: 900px) {
  .op-select {
    display: flex;
  }

  .group {
    display: none;
  }
}
</style>
