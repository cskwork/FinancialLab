/**
 * Portfolio Analytics Store
 * 보유 종목 요약과 리스크 지표 조회 (Web Worker 활용)
 */

import { defineStore } from 'pinia'
import { ref, shallowRef } from 'vue'
import Decimal from 'decimal.js'
import { apiClient } from '@/services/api'
import type {
  HoldingResponse,
  MetricSnapshotResponse,
  TransactionResponse
} from '@/services/api/schemas'
import { logger } from '@/utils/logger'
import { useAuthStore } from './authStore'
import { useConfigStore } from './configStore'
import { candleRepository } from '@/services/db/repositories'
import type { Transaction } from '@/services/db/schema'
import { buildPerformance, matchesHoldings, type PerformanceReport } from '@/utils/portfolioPerformance'

interface MetricsWorkerResult {
  sharpeRatio: number
  volatility: number
  maxDrawdown: number
  avgReturn: number
  stdDev: number
}

async function buildWeightedReturns(holdings: HoldingResponse[]): Promise<number[]> {
  if (holdings.length === 0) {
    return []
  }

  const totalValue = holdings.reduce((acc, holding) => acc + holding.marketValue, 0)
  if (totalValue === 0) return []

  const returnsByDate = new Map<string, number>()

  for (const holding of holdings) {
    const candles = await candleRepository.findBySymbol(holding.symbol)
    const weight = holding.marketValue / totalValue

    for (let i = 1; i < candles.length; i++) {
      const prev = candles[i - 1]
      const curr = candles[i]
      if (!prev || !curr || prev.close === 0) continue

      const dailyReturn = ((curr.close - prev.close) / prev.close) * 100
      const current = returnsByDate.get(curr.date) ?? 0
      returnsByDate.set(curr.date, current + dailyReturn * weight)
    }
  }

  return Array.from(returnsByDate.entries())
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([, value]) => value)
}

function runMetricsWorker(returns: number[]): Promise<MetricsWorkerResult> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('../workers/metricsWorker.ts', import.meta.url), { type: 'module' })

    worker.onmessage = (event: MessageEvent<{ type: string; data?: MetricsWorkerResult; error?: string }>) => {
      if (event.data.type === 'success' && event.data.data) {
        resolve(event.data.data)
      } else if (event.data.type === 'error') {
        reject(new Error(event.data.error ?? 'Metrics worker failed'))
      }
      worker.terminate()
    }

    worker.onerror = (error) => {
      worker.terminate()
      reject(error)
    }

    worker.postMessage({ type: 'calculateMetrics', params: { returns } })
  })
}

/** 대시보드가 쓰는 위험 지표. 현금은 거래 원장(cashLedger)에서 따로 계산한다. */
type RiskMetrics = Omit<MetricSnapshotResponse, 'cash'>

function composeMetricSnapshot(
  portfolioId: number,
  totalValue: number,
  returns: number[],
  workerResult: MetricsWorkerResult
): RiskMetrics {
  const pnlDaily = returns.at(-1) ? (returns.at(-1)! / 100) * totalValue : 0
  const cumulativeReturn = returns.reduce(
    (acc, ret) => acc.times(new Decimal(1).plus(ret / 100)),
    new Decimal(1)
  )
  const pnlYTD = cumulativeReturn.minus(1).times(totalValue).toNumber()

  return {
    id: Number(new Date().getTime()),
    portfolioId,
    asOf: new Date().toISOString(),
    totalValue,
    pnlDaily,
    pnlYTD,
    volatility: workerResult.volatility,
    sharpe: workerResult.sharpeRatio,
    maxDrawdown: workerResult.maxDrawdown
  }
}

/** incomplete: 받은 거래 목록만으로는 보유 수량이 맞지 않아 성과를 계산하지 않은 상태 */
export type PerformanceStatus = 'idle' | 'ready' | 'incomplete' | 'failed'

export const useAnalyticsStore = defineStore('analytics', () => {
  const authStore = useAuthStore()
  const configStore = useConfigStore()

  const holdings = ref<HoldingResponse[]>([])
  const metrics = ref<RiskMetrics | null>(null)
  const performance = shallowRef<PerformanceReport | null>(null)
  const performanceStatus = ref<PerformanceStatus>('idle')
  let performanceRun = 0
  const isLoading = ref(false)
  const error = ref<string | null>(null)

  async function fetchAnalytics(portfolioId: number) {
    if (!authStore.token) {
      error.value = '로그인이 필요합니다'
      return
    }

    isLoading.value = true
    error.value = null

    try {
      const holdingsResponse = await apiClient.getHoldings(portfolioId, authStore.token)
      if (!holdingsResponse.success || !holdingsResponse.data) {
        error.value = holdingsResponse.error?.message ?? '보유 종목 정보를 불러오지 못했습니다'
        return
      }

      holdings.value = holdingsResponse.data
      const totalValue = holdings.value.reduce((acc, holding) => acc + holding.marketValue, 0)

      if (configStore.isMockMode) {
        const returns = await buildWeightedReturns(holdings.value)
        // 보유 종목이 없거나 샘플 시세가 없는 종목뿐이면 위험 지표를 계산할 자료가 없다 (오류가 아니다)
        metrics.value = returns.length
          ? composeMetricSnapshot(portfolioId, totalValue, returns, await runMetricsWorker(returns))
          : null
      } else {
        const metricsResponse = await apiClient.getPortfolioMetrics(portfolioId, authStore.token)
        if (metricsResponse.success && metricsResponse.data) {
          metrics.value = metricsResponse.data
        } else {
          error.value = metricsResponse.error?.message ?? '리스크 지표를 불러오지 못했습니다'
        }
      }
    } catch (err) {
      error.value = err instanceof Error ? err.message : '지표 조회 중 오류'
    } finally {
      isLoading.value = false
    }
  }

  /** 원장과 샘플 종가로 날짜별 성과를 계산한다. fetchAnalytics로 보유 종목을 받은 뒤 호출한다. */
  async function computePerformance(transactions: TransactionResponse[]) {
    const run = ++performanceRun
    performance.value = null
    performanceStatus.value = 'idle'
    const ledger: Transaction[] = transactions.map((tx) => ({ ...tx, timestamp: new Date(tx.timestamp) }))

    try {
      if (!matchesHoldings(ledger, holdings.value)) {
        performanceStatus.value = 'incomplete'
        return
      }
      const symbols = [...new Set(ledger.flatMap((tx) => tx.symbol ?? []))]
      const closes = await Promise.all(
        symbols.map(async (symbol) => [symbol, await candleRepository.findBySymbol(symbol)] as const)
      )
      if (run !== performanceRun) return // 그 사이 다른 포트폴리오를 선택했다
      performance.value = buildPerformance(ledger, new Map(closes))
      performanceStatus.value = 'ready'
    } catch (err) {
      logger.error('Failed to compute portfolio performance', err)
      performanceStatus.value = 'failed'
    }
  }

  function reset() {
    performanceRun += 1
    holdings.value = []
    metrics.value = null
    performance.value = null
    performanceStatus.value = 'idle'
    error.value = null
  }

  return {
    holdings,
    metrics,
    performance,
    performanceStatus,
    isLoading,
    error,
    fetchAnalytics,
    computePerformance,
    reset
  }
})
