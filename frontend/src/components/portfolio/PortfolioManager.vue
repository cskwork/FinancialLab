<!--
  PortfolioManager: create, rename and delete portfolios in one dialog.
  Deleting also removes the portfolio's records, so it asks again in place and says what is lost.
-->
<template>
  <button type="button" class="btn manage" @click="open">
    <Settings2 aria-hidden="true" />
    {{ t('portfolios.manage') }}
  </button>

  <dialog ref="dialogRef" class="dialog" aria-labelledby="portfolios-heading" @close="reset" @click.self="dialogRef?.close()">
    <div class="dialog-body">
      <div class="block-head">
        <h2 id="portfolios-heading">{{ t('portfolios.heading') }}</h2>
        <button type="button" class="icon-btn" :aria-label="t('common.close')" @click="dialogRef?.close()">
          <X aria-hidden="true" />
        </button>
      </div>

      <form class="create" @submit.prevent="create">
        <div class="field">
          <label for="portfolio-new">{{ t('portfolios.newName') }}</label>
          <input id="portfolio-new" v-model="newName" type="text" :maxlength="NAME_MAX" autocomplete="off" :placeholder="t('portfolios.newPlaceholder')" />
        </div>
        <button type="submit" class="btn btn--primary" :disabled="busy">{{ t('portfolios.create') }}</button>
      </form>

      <p v-if="message" class="form-error" role="alert">{{ message }}</p>

      <ul class="rows">
        <li v-for="portfolio in portfolios" :key="portfolio.id" class="row">
          <form v-if="editing === portfolio.id" class="create" @submit.prevent="rename(portfolio.id)">
            <div class="field">
              <label :for="`portfolio-${portfolio.id}`">{{ t('portfolios.name') }}</label>
              <input :id="`portfolio-${portfolio.id}`" v-model="editName" type="text" :maxlength="NAME_MAX" autocomplete="off" />
            </div>
            <button type="submit" class="btn btn--primary" :disabled="busy">{{ t('common.save') }}</button>
            <button type="button" class="btn btn--quiet" @click="closeRow(portfolio.id)">{{ t('common.cancel') }}</button>
          </form>

          <div v-else-if="deleting === portfolio.id" class="confirm">
            <p>{{ t('portfolios.confirmDelete', { name: portfolio.name }) }}</p>
            <div class="confirm-actions">
              <button type="button" class="btn btn--danger" :disabled="busy" @click="remove(portfolio.id)">{{ t('portfolios.deleteForever') }}</button>
              <button :id="`portfolio-keep-${portfolio.id}`" type="button" class="btn btn--quiet" @click="closeRow(portfolio.id)">{{ t('common.cancel') }}</button>
            </div>
          </div>

          <template v-else>
            <button
              :id="`portfolio-pick-${portfolio.id}`"
              type="button"
              class="pick"
              :aria-current="portfolio.id === store.currentPortfolio?.id"
              @click="select(portfolio.id)"
            >
              <Check v-if="portfolio.id === store.currentPortfolio?.id" aria-hidden="true" />
              <span>{{ portfolio.name }}</span>
            </button>
            <button type="button" class="icon-btn" :aria-label="t('portfolios.renameLabel', { name: portfolio.name })" @click="startRename(portfolio.id, portfolio.name)">
              <Pencil aria-hidden="true" />
            </button>
            <button type="button" class="icon-btn danger" :aria-label="t('portfolios.deleteLabel', { name: portfolio.name })" @click="startDelete(portfolio.id)">
              <Trash2 aria-hidden="true" />
            </button>
          </template>
        </li>
      </ul>
    </div>
  </dialog>
</template>

<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Check, Pencil, Settings2, Trash2, X } from 'lucide-vue-next'
import { usePortfolioStore } from '@/stores/portfolioStore'
import { useToast } from '@/composables/useToast'
import { failureMessage } from '@/utils/localizedMessages'
import { PORTFOLIO_NAME_MAX as NAME_MAX, checkPortfolioName } from '@/utils/portfolioName'
import { displaySampleText } from '@/utils/sampleText'

const emit = defineEmits<{ change: [] }>()

const { t, locale } = useI18n()
const store = usePortfolioStore()
const portfolios = computed(() => store.portfolios.map((portfolio) => ({ ...portfolio, name: displaySampleText(portfolio.name, locale.value) })))
const toast = useToast()

const dialogRef = ref<HTMLDialogElement | null>(null)
const newName = ref('')
const editing = ref<number | null>(null)
const editName = ref('')
const deleting = ref<number | null>(null)
const message = ref('')
const busy = ref(false)

function open() {
  dialogRef.value?.showModal()
}

function reset() {
  newName.value = ''
  editing.value = null
  deleting.value = null
  message.value = ''
}

/** 행의 내용이 바뀌면 누른 버튼이 사라지므로 새 요소로 포커스를 옮긴다 */
async function focusById(id: string) {
  await nextTick()
  document.getElementById(id)?.focus()
}

function closeRow(id: number) {
  editing.value = null
  deleting.value = null
  void focusById(`portfolio-pick-${id}`)
}

function startRename(id: number, name: string) {
  message.value = ''
  deleting.value = null
  editing.value = id
  editName.value = name
  void focusById(`portfolio-${id}`)
}

function startDelete(id: number) {
  message.value = ''
  editing.value = null
  deleting.value = id
  void focusById(`portfolio-keep-${id}`)
}

/** 이름이 올바르면 다듬은 이름을, 아니면 사유를 표시하고 null을 돌려준다 */
function acceptName(raw: string, selfId?: number): string | null {
  const result = checkPortfolioName(raw, portfolios.value.filter((p) => p.id !== selfId).map((p) => p.name))
  message.value = result.ok ? '' : t(result.reason === 'empty' ? 'portfolios.nameRequired' : 'portfolios.nameTaken')
  return result.ok ? result.name : null
}

/** 저장 중에는 다른 저장을 받지 않는다. 실패하면 사유를 남기고 대화상자를 유지한다. */
async function save(action: () => Promise<boolean>, failureKey: string): Promise<boolean> {
  if (busy.value) return false
  busy.value = true
  message.value = ''
  try {
    const saved = await action()
    if (!saved) {
      message.value = failureMessage(failureKey, store.error)
      store.clearError()
    }
    return saved
  } finally {
    busy.value = false
  }
}

async function create() {
  const name = acceptName(newName.value)
  if (!name) return
  if (!(await save(() => store.createPortfolio(name, 'USD'), 'portfolios.createFailed'))) return
  const created = store.portfolios.at(-1)
  if (created) store.setCurrentPortfolio(created)
  toast.success(t('portfolios.created', { name }))
  dialogRef.value?.close()
  emit('change')
}

async function rename(id: number) {
  const name = acceptName(editName.value, id)
  if (!name) return
  if (await save(() => store.updatePortfolio(id, { name }), 'portfolios.renameFailed')) closeRow(id)
}

async function remove(id: number) {
  const wasCurrent = store.currentPortfolio?.id === id
  if (!(await save(() => store.deletePortfolio(id), 'portfolios.deleteFailed'))) return
  deleting.value = null
  toast.warning(t('portfolios.deleted'))
  if (!wasCurrent) return focusById('portfolio-new')
  dialogRef.value?.close()
  if (store.currentPortfolio) store.setCurrentPortfolio(store.currentPortfolio)
  emit('change')
}

function select(id: number) {
  const portfolio = store.portfolios.find((p) => p.id === id)
  if (portfolio) store.setCurrentPortfolio(portfolio)
  dialogRef.value?.close()
  emit('change')
}
</script>

<style scoped>
.dialog {
  width: min(36rem, calc(100vw - 2 * var(--space-4)));
  max-height: calc(100dvh - 2 * var(--space-6));
  padding: 0;
  color: var(--ink);
  background-color: var(--paper-raised);
  border: 2px solid var(--rule-strong);
  box-shadow: var(--shadow-lg);
}

.dialog::backdrop {
  background-color: rgb(8 29 53 / 0.45);
}

.dialog-body {
  padding: var(--space-5) var(--space-6) var(--space-6);
}

.block-head {
  align-items: center;
}

.create {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: var(--space-3);
  width: 100%;
}

.create .field {
  flex: 1 1 14rem;
}

.field input {
  background-color: var(--paper);
}

.form-error {
  margin: var(--space-3) 0 0;
  color: var(--red-pencil);
}

.rows {
  list-style: none;
  margin-top: var(--space-6);
  border-top: 1px solid var(--rule);
}

.row {
  display: flex;
  align-items: center;
  gap: var(--space-1);
  padding: var(--space-2) 0;
  border-bottom: 1px solid var(--rule);
}

.pick {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  flex: 1;
  min-width: 0;
  min-height: 44px;
  padding: 0 var(--space-2);
  text-align: left;
  overflow-wrap: anywhere;
}

.pick[aria-current='true'] {
  font-weight: 600;
}

.pick:hover {
  background-color: var(--paper-sunk);
}

.pick svg,
.icon-btn svg {
  width: 18px;
  height: 18px;
  flex: none;
}

.icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  flex: none;
  color: var(--ink-2);
}

.icon-btn:hover {
  color: var(--ink);
  background-color: var(--paper-sunk);
}

.icon-btn.danger:hover {
  color: var(--red-pencil);
}

.confirm p {
  margin-bottom: var(--space-3);
  overflow-wrap: anywhere;
}

.confirm-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

@media (max-width: 720px) {
  .manage {
    width: 100%;
  }
}
</style>
