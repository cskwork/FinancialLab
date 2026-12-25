/**
 * Toast Store
 * 사용자 피드백 메시지를 전역 관리 (Pinia)
 */

import { defineStore } from 'pinia'
import { ref } from 'vue'

export type ToastVariant = 'info' | 'success' | 'warning' | 'error'

export interface ToastMessage {
  id: string
  type: ToastVariant
  message: string
  actionLabel?: string
  action?: () => void
  timeout?: number
}

const DEFAULT_TIMEOUT = 5000
/** 한 번에 보이는 수. 더 쌓이면 화면의 합계와 버튼을 가린다 */
const MAX_VISIBLE = 3

export const useToastStore = defineStore('toast', () => {
  const toasts = ref<ToastMessage[]>([])

  /**
   * 토스트 추가
   */
  function addToast(toast: Omit<ToastMessage, 'id'>) {
    const id = crypto.randomUUID()
    const timeout = toast.timeout ?? DEFAULT_TIMEOUT

    const newToast: ToastMessage = {
      id,
      timeout,
      ...toast
    }

    // 자리가 없으면 오래된 것부터 치우되 오류는 되도록 남긴다
    if (toasts.value.length >= MAX_VISIBLE) {
      removeToast((toasts.value.find(({ type }) => type !== 'error') ?? toasts.value[0]!).id)
    }
    toasts.value.push(newToast)

    if (timeout > 0) {
      window.setTimeout(() => removeToast(id), timeout)
    }

    return id
  }

  /**
   * 토스트 제거
   */
  function removeToast(id: string) {
    toasts.value = toasts.value.filter((toast) => toast.id !== id)
  }

  /**
   * 모든 토스트 초기화
   */
  function clearToasts() {
    toasts.value = []
  }

  return {
    toasts,
    addToast,
    removeToast,
    clearToasts
  }
})
