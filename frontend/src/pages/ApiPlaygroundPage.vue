<template>
  <div class="page playground-page">
    <TitleBlock :title="t('playground.title')" :sheet="t('playground.sheet')" :sheet-label="t('common.appendix')">
      {{ configStore.isMockMode ? t('playground.subtitleMock') : t('playground.subtitleLive', { url: configStore.backendUrl }) }}
    </TitleBlock>

    <LoadingSpinner v-if="specStatus === 'loading'" :message="t('playground.loadingSpec')" />
    <EmptySheet v-else-if="specStatus === 'failed'">
      {{ t('playground.specLoadFailed') }}
      <template #action>
        <button type="button" class="btn btn--primary" @click="loadSpec">{{ t('playground.retry') }}</button>
      </template>
    </EmptySheet>

    <template v-else>
      <div class="session" :class="{ missing: !session }">
        <p v-if="session">{{ t('playground.signedInAs', { email: authStore.currentUserEmail ?? '' }) }}</p>
        <template v-else>
          <p>{{ t('playground.sessionNeeded') }}</p>
          <button v-if="configStore.isMockMode" type="button" class="btn" :disabled="isStarting" @click="startSession">{{ t('playground.startSession') }}</button>
          <router-link v-else :to="{ path: '/login', query: { redirect: route.fullPath } }" class="btn">{{ t('common.login') }}</router-link>
        </template>
      </div>

      <div class="content">
        <OperationList class="sidebar" :operations="operations" :selected="operation" :summary-of="summaryOf" @select="select" />

        <article v-if="operation" class="details">
          <header class="details-header">
            <h2>{{ summaryOf(operation) }}</h2>
            <p>{{ specText(operation.description, locale) }}</p>
            <code>{{ operation.method }} {{ operation.path }}</code>
          </header>

          <form class="request" @submit.prevent="submit">
            <div v-if="operation.parameters.length > 0" class="params">
              <div v-for="parameter in operation.parameters" :key="parameter.name" class="field">
                <label :for="`param-${parameter.name}`">{{ parameter.name }}{{ parameter.required ? ' *' : '' }}</label>
                <select v-if="parameter.options.length > 0" :id="`param-${parameter.name}`" v-model="params[parameter.name]">
                  <option value="">{{ t('playground.any') }}</option>
                  <option v-for="option in parameter.options" :key="option" :value="option">{{ option }}</option>
                </select>
                <template v-else>
                  <input :id="`param-${parameter.name}`" v-model="params[parameter.name]" type="text" autocomplete="off" :list="parameter.name === 'id' ? 'record-ids' : undefined" />
                  <datalist v-if="parameter.name === 'id'" id="record-ids">
                    <option v-for="choice in idChoices" :key="choice.id" :value="choice.id">{{ choice.name }}</option>
                  </datalist>
                </template>
              </div>
            </div>

            <div v-if="operation.bodyExample !== undefined" class="field">
              <label for="request-body">{{ t('playground.requestBody') }}</label>
              <textarea id="request-body" v-model="bodyText" :rows="bodyText.split('\n').length + 1" spellcheck="false"></textarea>
            </div>

            <p v-if="inputError" class="form-error" role="alert">{{ inputError }}</p>

            <ConfirmStrip
              v-if="confirming"
              class="confirm"
              :message="t(configStore.isMockMode ? 'playground.confirmDelete' : 'playground.confirmDeleteLive', { request: `${operation.method} ${url}` })"
              :confirm-label="t('playground.sendDelete')"
              :busy="isExecuting"
              @confirm="send"
              @cancel="confirming = false"
            />
            <div v-else class="actions">
              <button type="submit" class="btn btn--primary" :disabled="isExecuting">
                <Send aria-hidden="true" />
                {{ isExecuting ? t('playground.executing') : t('playground.execute') }}
              </button>
              <CopyButton :label="t('playground.copyCurl')" :text="curl" />
            </div>
          </form>

          <section class="response" aria-labelledby="response-heading" aria-live="polite">
            <template v-if="response">
              <div class="response-head">
                <h3 id="response-heading">{{ t('playground.response') }}</h3>
                <span class="fig" :class="response.status < 400 ? 'answer' : 'failed'">{{ response.status }}</span>
                <span class="muted">{{ t('playground.duration', { ms: response.ms }) }}</span>
                <CopyButton :label="t('playground.copyBody')" :text="pretty(response.body)" />
              </div>
              <pre tabindex="0">{{ pretty(response.body) }}</pre>
            </template>
            <template v-else>
              <h3 id="response-heading">{{ t('playground.exampleResponse') }}</h3>
              <pre tabindex="0">{{ pretty(operation.responseExample ?? {}) }}</pre>
            </template>
          </section>

          <OperationReference :operation="operation" />
        </article>
        <EmptySheet v-else compact>{{ t('playground.selectPrompt') }}</EmptySheet>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { Send } from 'lucide-vue-next'
import ConfirmStrip from '@/components/common/ConfirmStrip.vue'
import CopyButton from '@/components/common/CopyButton.vue'
import LoadingSpinner from '@/components/common/LoadingSpinner.vue'
import EmptySheet from '@/components/pad/EmptySheet.vue'
import TitleBlock from '@/components/pad/TitleBlock.vue'
import OperationList from '@/components/playground/OperationList.vue'
import OperationReference from '@/components/playground/OperationReference.vue'
import { usePlaygroundSession } from '@/composables/usePlaygroundSession'
import { useToast } from '@/composables/useToast'
import { apiClient } from '@/services/api'
import { callLive, callMock, type PlaygroundResponse } from '@/services/api/playground'
import { useAuthStore } from '@/stores/authStore'
import { useConfigStore } from '@/stores/configStore'
import { usePortfolioStore } from '@/stores/portfolioStore'
import { failureMessage } from '@/utils/localizedMessages'
import { specText } from '@/utils/apiKorean'
import { logger } from '@/utils/logger'
import { bodyFromRecord, buildUrl, missingParameters, parseSpec, toCurl, type ApiOperation, type OpenApiSpec } from '@/utils/openApiSpec'

const route = useRoute()
const router = useRouter()
const { t, te, locale } = useI18n()
const configStore = useConfigStore()
const authStore = useAuthStore()
const portfolioStore = usePortfolioStore()
const toast = useToast()
const { session, isStarting, startDemo, adopt } = usePlaygroundSession()

const specStatus = ref<'loading' | 'ready' | 'failed'>('loading')
const operations = ref<ApiOperation[]>([])
const operation = ref<ApiOperation | null>(null)
const params = ref<Record<string, string>>({})
const bodyText = ref('')
const inputError = ref('')
const confirming = ref(false)
const isExecuting = ref(false)
const response = ref<(PlaygroundResponse & { ms: number }) | null>(null)
interface RecordChoice {
  id: number
  name: string
  /** 기록을 고치는 작업(PUT, PATCH)의 본문을 채울 때 쓰는 원래 기록 */
  record?: object
}

/** 지금 고른 작업의 {id}에 넣을 수 있는 기록 */
const idChoices = ref<RecordChoice[]>([])

const url = computed(() => (operation.value ? buildUrl(operation.value, params.value) : ''))
const curl = computed(() =>
  operation.value
    ? toCurl(operation.value, configStore.backendUrl, url.value, operation.value.bodyExample === undefined ? undefined : bodyText.value)
    : ''
)

const pretty = (value: unknown) => (typeof value === 'string' ? value : JSON.stringify(value, null, 2))

// OpenAPI 원문 summary는 그대로 두고, 번들 명세의 operationId만 현재 언어 이름으로 보여준다 (모르는 작업은 원문)
function summaryOf({ operationId, summary }: ApiOperation): string {
  const key = `playground.summaries.${operationId}`
  return te(key) ? t(key) : summary
}

async function loadSpec() {
  specStatus.value = 'loading'
  try {
    const res = await fetch('/docs/openapi.json')
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    operations.value = parseSpec((await res.json()) as OpenApiSpec)
    specStatus.value = 'ready'
  } catch (error) {
    specStatus.value = 'failed'
    logger.error('Failed to load the OpenAPI document', error)
    return
  }
  const wanted = operations.value.find(({ operationId }) => operationId === route.query.op)
  const first = operations.value.find(({ operationId }) => operationId === (session.value ? 'getHoldings' : 'login'))
  await open(wanted ?? first ?? operations.value[0] ?? null)
}

function select(next: ApiOperation) {
  void router.replace({ query: { ...route.query, op: next.operationId } })
  void open(next)
}

/** 작업을 열고, 지금 세션에서 바로 보낼 수 있는 값으로 채운다 */
async function open(next: ApiOperation | null) {
  operation.value = next
  response.value = null
  inputError.value = ''
  confirming.value = false
  idChoices.value = []
  if (!next) return
  params.value = Object.fromEntries(next.parameters.map(({ name, example }) => [name, example]))
  bodyText.value = next.bodyExample === undefined ? '' : pretty(next.bodyExample)

  const choices = await recordsFor(next)
  if (operation.value !== next) return
  idChoices.value = choices
  // 지우는 작업은 대상을 직접 고르게 한다
  if (next.method !== 'DELETE' && choices[0]) params.value.id ||= String(choices[0].id)
  if (session.value && 'userId' in params.value) params.value.userId ||= String(session.value.userId)
  bodyText.value = withCurrentIds(next)
}

const editsRecord = ({ method }: ApiOperation) => method === 'PUT' || method === 'PATCH'

function withCurrentIds(next: ApiOperation): string {
  if (typeof next.bodyExample !== 'object' || next.bodyExample === null) return bodyText.value
  // 저장된 값으로 시작해야, 그대로 보내도 사용자의 기록이 바뀌지 않는다
  const { record } = idChoices.value.find(({ id }) => String(id) === params.value.id) ?? {}
  if (editsRecord(next) && record) return pretty(bodyFromRecord(next, record))
  const body: Record<string, unknown> = { ...next.bodyExample }
  if ('userId' in body && session.value) body.userId = session.value.userId
  if ('portfolioId' in body && params.value.id) body.portfolioId = Number(params.value.id)
  return pretty(body)
}

watch(() => params.value.id, () => {
  if (operation.value && editsRecord(operation.value)) bodyText.value = withCurrentIds(operation.value)
})

async function recordsFor({ path }: ApiOperation): Promise<RecordChoice[]> {
  if (!session.value || !path.includes('{id}')) return []
  if (portfolioStore.portfolios.length === 0) await portfolioStore.fetchPortfolios()
  const current = portfolioStore.currentPortfolio
  const { token } = session.value
  // 지금 포트폴리오를 앞에 둔다. 다른 포트폴리오의 기록도 번호로 고칠 수 있으므로 함께 읽는다.
  const portfolios = portfolioStore.portfolios.toSorted((a, b) => Number(b.id === current?.id) - Number(a.id === current?.id))
  if (path.startsWith('/v1/goals/')) {
    const goals = await Promise.all(portfolios.map(({ id }) => apiClient.getGoals(id, token)))
    return goals.flatMap(({ data }) => data ?? []).map((record) => ({ id: record.id, name: record.name, record }))
  }
  if (path.startsWith('/v1/plans/')) {
    const plans = await Promise.all(portfolios.map(({ id }) => apiClient.getPlans(id, token)))
    return plans.flatMap(({ data }) => data ?? []).map((record) => ({ id: record.id, name: record.symbol, record }))
  }
  if (path.startsWith('/v1/transactions/')) {
    const rows = current ? ((await apiClient.getTransactions(current.id, token)).data ?? []) : []
    return rows.map(({ id, type, symbol, note }) => ({ id, name: [type, symbol, note].filter(Boolean).join(' ') }))
  }
  return portfolios.map((record) => ({ id: record.id, name: record.name, record }))
}

function readBody(): { ok: true; value: unknown } | { ok: false } {
  if (operation.value?.bodyExample === undefined) return { ok: true, value: undefined }
  try {
    return { ok: true, value: JSON.parse(bodyText.value) }
  } catch (error) {
    inputError.value = failureMessage('playground.invalidJson', error instanceof Error ? error.message : null)
    return { ok: false }
  }
}

function submit() {
  if (!operation.value || isExecuting.value) return
  inputError.value = ''
  const missing = missingParameters(operation.value, params.value)
  if (missing.length > 0) {
    inputError.value = t('playground.missingParameters', { names: missing.join(', ') })
    document.getElementById(`param-${missing[0]}`)?.focus()
    return
  }
  if (operation.value.method === 'DELETE') confirming.value = true
  else void send()
}

async function send() {
  const current = operation.value
  const body = readBody()
  if (!current || !body.ok || isExecuting.value) return
  isExecuting.value = true
  const request = { operation: current, url: url.value, params: params.value, body: body.value }
  const startedAt = performance.now()
  try {
    const result = configStore.isMockMode
      ? await callMock(request, session.value)
      : await callLive(request, configStore.backendUrl, session.value)
    if (operation.value === current) response.value = { ...result, ms: Math.round(performance.now() - startedAt) }
    if (result.status < 400) await afterSuccess(current, result.body)
  } catch (error) {
    // fetch 자체가 실패한 경우 (서버가 꺼져 있거나 CORS가 막음)
    inputError.value = failureMessage('playground.requestFailed', error instanceof Error ? error.message : null)
  } finally {
    isExecuting.value = false
    confirming.value = false
  }
}

/** 화면의 다른 곳이 쓰는 세션과 포트폴리오 목록, 고를 수 있는 기록을 방금 보낸 요청에 맞춘다 */
async function afterSuccess(current: ApiOperation, body: unknown) {
  const { operationId, tag, method } = current
  if (operationId === 'login') await adopt(body)
  else if (tag === 'Portfolios' && method !== 'GET') await portfolioStore.fetchPortfolios()
  if (method === 'GET' || operation.value !== current) return
  const choices = await recordsFor(current)
  if (operation.value === current) idChoices.value = choices
}

async function startSession() {
  if (!(await startDemo())) {
    toast.error(failureMessage('playground.sessionFailed', authStore.error))
    return
  }
  await open(operation.value)
}

onMounted(loadSpec)
</script>

<style scoped>
.session {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2) var(--space-6);
  margin-bottom: var(--space-8);
}

.session p {
  margin: 0;
  color: var(--ink-2);
}

.session.missing p {
  color: var(--ink);
}

.content {
  display: grid;
  grid-template-columns: minmax(0, 20rem) minmax(0, 1fr);
  gap: var(--space-10);
  align-items: start;
}

.details {
  min-width: 0;
}

.details-header {
  padding-bottom: var(--space-4);
  margin-bottom: var(--space-6);
  border-bottom: 2px solid var(--rule-strong);
}

.details-header h2 {
  margin-bottom: var(--space-1);
}

.details-header p {
  margin-bottom: var(--space-3);
  color: var(--ink-2);
}

.details-header code {
  overflow-wrap: anywhere;
}

.request {
  display: grid;
  gap: var(--space-4);
}

.params {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 13rem), 1fr));
  gap: var(--space-4);
}

.request textarea {
  font-family: var(--font-figure);
  font-size: var(--text-sm);
}

.actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-3);
}

.form-error {
  margin: 0;
  color: var(--red-pencil);
}

.confirm {
  padding: var(--space-3) var(--space-4);
  background-color: var(--paper-sunk);
}

.response {
  margin-top: var(--space-8);
}

.response h3 {
  margin: 0 0 var(--space-3);
}

.response-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-3) var(--space-4);
  margin-bottom: var(--space-3);
}

.response-head h3 {
  margin: 0;
}

.response-head .btn {
  margin-left: auto;
}

.failed {
  color: var(--red-pencil);
  font-weight: 600;
}

.response pre {
  max-height: 28rem;
  font-size: var(--text-xs);
}

@media (max-width: 900px) {
  .content {
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-6);
  }
}
</style>
