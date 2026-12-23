/**
 * 거래 내역 CSV 내보내기
 * CSV 가져오기(utils/csvImport.ts)가 그대로 다시 읽을 수 있는 열과 값을 쓴다.
 */

import Papa from 'papaparse'
import type { TransactionResponse } from '@/services/api/schemas'

export const CSV_COLUMNS = ['type', 'symbol', 'qty', 'price', 'fee', 'timestamp', 'note'] as const

/** 수식으로 해석될 수 있는 셀. 사용자가 직접 쓴 앞자리 '도 구분되도록 함께 ' 하나를 더 붙인다. */
const FORMULA_START = /^'*[=+\-@\t\r]/

/** 오래된 거래부터. 수식으로 해석될 수 있는 셀은 앞에 '를 붙이며, 가져올 때 다시 뗀다. */
export function transactionsToCsv(transactions: TransactionResponse[]): string {
  const rows = transactions
    .toSorted((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp) || a.id - b.id)
    .map((tx) => CSV_COLUMNS.map((column) => tx[column] ?? ''))
  return Papa.unparse({ fields: [...CSV_COLUMNS], data: rows }, { escapeFormulae: FORMULA_START })
}

export function csvFileName(portfolioName: string, day: string): string {
  const slug = portfolioName.normalize('NFC').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 60)
  return `finlab-${slug || 'portfolio'}-${day}.csv`
}

/** 엑셀이 한글을 올바르게 열도록 UTF-8 BOM을 붙여 내려받는다 */
export function downloadCsv(csv: string, fileName: string): void {
  const url = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
  // 다운로드가 시작된 뒤에 해제한다 (Safari는 즉시 해제하면 실패한다)
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
