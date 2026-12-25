/**
 * 목록 한 구역(목표 또는 계획)의 편집 상태
 * 한 번에 하나만 연다: 새로 만들기, 한 항목 고치기, 한 항목 삭제 확인. 저장 중에는 다른 저장을 받지 않는다.
 */

import { nextTick, ref } from 'vue'
import { useGoalPlanStore } from '@/stores/goalPlanStore'
import { failureMessage } from '@/utils/localizedMessages'
import { useToast } from './useToast'

type OpenState = { mode: 'create' } | { mode: 'edit' | 'delete' | 'savings'; id: number } | null

export function useRecordPanel(kind: 'goal' | 'plan') {
  const store = useGoalPlanStore()
  const toast = useToast()
  const open = ref<OpenState>(null)
  const saving = ref(false)
  /** 방금 저장한 기록. 목록에서 어느 줄인지 표시한다. */
  const justSaved = ref<number | null>(null)

  const isOpen = (mode: 'edit' | 'delete' | 'savings', id: number) =>
    open.value !== null && open.value.mode === mode && 'id' in open.value && open.value.id === id

  /** 닫으면 누른 버튼이 다시 나타나므로 포커스를 그 항목으로 돌려준다 */
  async function close() {
    const id = open.value && 'id' in open.value ? open.value.id : null
    open.value = null
    await nextTick()
    document.getElementById(id === null ? `${kind}-add` : `${kind}-edit-${id}`)?.focus()
  }

  async function run(action: () => Promise<boolean>, messages: { done: string; failedKey: string; removed?: boolean; savedId?: () => number | undefined }) {
    if (saving.value) return
    saving.value = true
    try {
      if (await action()) {
        if (messages.removed) toast.warning(messages.done)
        else toast.success(messages.done)
        justSaved.value = messages.savedId?.() ?? null
        await close()
        // 새 기록이 화면 밖에 생겨도 찾을 필요가 없게 한다
        if (justSaved.value !== null) document.getElementById(`${kind}-${justSaved.value}`)?.scrollIntoView({ block: 'nearest' })
      } else {
        toast.error(failureMessage(messages.failedKey, store.error))
        store.clearError()
      }
    } finally {
      saving.value = false
    }
  }

  return { open, saving, justSaved, isOpen, close, run }
}
