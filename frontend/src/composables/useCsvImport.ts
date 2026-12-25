/**
 * CSV 가져오기
 * 파일 해석은 워커가 맡고, 저장은 호출한 화면이 넘긴 save로 한 건씩 처리한다.
 */

import { onUnmounted, ref } from 'vue'
import type { CreateTransactionRequest } from '@/services/api/schemas'
import { importTransactions, toImportRequests, type InvalidCsvRow } from '@/utils/csvImport'
import { failureMessage, summarizeImportLocalized } from '@/utils/localizedMessages'

export interface CsvImportOutcome {
  complete: boolean
  message: string
}

type WorkerMessage =
  | { type: 'progress'; progress: number }
  | { type: 'success'; data: Array<Record<string, unknown>>; invalid?: InvalidCsvRow[] }
  | { type: 'error'; error?: string }

export function useCsvImport() {
  const isImporting = ref(false)
  const progress = ref(0)
  let worker: Worker | null = null

  function parse(file: File): Promise<{ rows: Array<Record<string, unknown>>; invalid: InvalidCsvRow[] }> {
    return new Promise((resolve, reject) => {
      worker = new Worker(new URL('../workers/csvImportWorker.ts', import.meta.url), { type: 'module' })
      worker.onmessage = ({ data }: MessageEvent<WorkerMessage>) => {
        if (data.type === 'progress') progress.value = data.progress
        else if (data.type === 'success') resolve({ rows: data.data, invalid: data.invalid ?? [] })
        else reject(new Error(data.error))
      }
      worker.onerror = (error) => reject(new Error(error.message))
      worker.postMessage({ type: 'parse', file })
    })
  }

  function stopWorker() {
    worker?.terminate()
    worker = null
  }

  /** save는 저장하지 못한 사유를, 저장했으면 null을 돌려준다 */
  async function importFile(
    file: File,
    portfolioId: number,
    save: (request: CreateTransactionRequest) => Promise<string | null>
  ): Promise<CsvImportOutcome> {
    isImporting.value = true
    progress.value = 0
    try {
      const { rows, invalid } = await parse(file)
      // 최신순 CSV도 FIFO 매도 검증을 통과하도록 시간순으로 저장하고, 거부된 행은 따로 알린다
      const { created, rejected } = await importTransactions(toImportRequests(rows, portfolioId), save)
      return summarizeImportLocalized(created, invalid, rejected)
    } catch (error) {
      return { complete: false, message: failureMessage('transactions.importFailed', error instanceof Error ? error.message : null) }
    } finally {
      stopWorker()
      isImporting.value = false
    }
  }

  onUnmounted(stopWorker)

  return { isImporting, progress, importFile }
}
