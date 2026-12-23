/**
 * Backtest Worker
 * 백테스트 계산(utils/backtest.ts)을 메인 스레드 밖에서 실행하는 메시지 어댑터
 */

import { runBacktest, type BacktestParams, type BacktestResult } from '@/utils/backtest'

export type BacktestWorkerResponse =
  | { type: 'success'; data: BacktestResult }
  | { type: 'error'; error: string }

self.addEventListener('message', (event: MessageEvent<{ type: 'runBacktest'; params: BacktestParams }>) => {
  if (event.data.type !== 'runBacktest') return

  let response: BacktestWorkerResponse
  try {
    response = { type: 'success', data: runBacktest(event.data.params) }
  } catch (error) {
    response = { type: 'error', error: error instanceof Error ? error.message : 'Unknown error' }
  }
  postMessage(response)
})
