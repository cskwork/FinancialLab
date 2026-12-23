/**
 * 포트폴리오 성과
 * 거래 원장을 날짜순으로 재생하며 매일의 평가액, 취득 원가, 실현 손익을 계산하는 순수 함수.
 *
 * 규칙
 * - 거래일은 거래 시각의 UTC 날짜다 (미국 정규장 시각은 UTC로도 같은 날짜다).
 * - 샘플 시세가 없는 날의 거래도 그 날짜의 점으로 남기고, 가장 최근 종가로 평가한다.
 * - 아직 종가가 없는 종목은 취득 원가로 평가한다. 보유 종목 표와 같은 규칙이라 마지막 점이 총 가치와 일치한다.
 */

import Decimal from 'decimal.js'
import type { Transaction } from '@/services/db/schema'
import type { PricePoint } from './equityCurve'
import { FifoCalculator, compareLedgerOrder, type SaleRecord } from './fifoCalculator'

export interface PerformancePoint {
  date: string
  marketValue: number
  costBasis: number
  /** 이 날까지의 실현 손익 + 미실현 손익 */
  totalPnL: number
  bought: boolean
  sold: boolean
}

export interface PerformanceReport {
  points: PerformancePoint[]
  marketValue: number
  costBasis: number
  unrealizedPnL: number
  realizedPnL: number
  totalPnL: number
  /** 전체 매수 금액(수수료 포함) 대비 총 손익 (%) */
  returnOnPurchases: number
  /** 최근 매도부터 */
  sales: SaleRecord[]
  /** 심볼별 마지막 종가. 시세가 없는 심볼은 들어 있지 않다. */
  lastCloses: Map<string, PricePoint>
}

const sessionDay = (timestamp: Date) => timestamp.toISOString().slice(0, 10)

/** 매수·매도가 없으면 null. 원장이 FIFO 규칙에 맞지 않으면 계산기의 오류를 그대로 던진다. */
export function buildPerformance(
  transactions: Transaction[],
  closesBySymbol: ReadonlyMap<string, PricePoint[]>
): PerformanceReport | null {
  const trades = transactions
    .filter((tx) => tx.type === 'BUY' || tx.type === 'SELL')
    .toSorted(compareLedgerOrder)
  if (trades.length === 0) return null

  const firstDay = sessionDay(trades[0]!.timestamp)
  const tracks = new Map(
    [...new Set(trades.map((tx) => tx.symbol!))].map((symbol) => [
      symbol,
      { closes: (closesBySymbol.get(symbol) ?? []).toSorted((a, b) => a.date.localeCompare(b.date)), next: 0 }
    ])
  )
  const days = new Set(trades.map((tx) => sessionDay(tx.timestamp)))
  for (const { closes } of tracks.values()) {
    for (const { date } of closes) if (date >= firstDay) days.add(date)
  }

  const calculator = new FifoCalculator()
  let nextTrade = 0
  let nextSale = 0
  let realized = new Decimal(0)
  let purchases = new Decimal(0)

  const points = [...days].sort().map((date): PerformancePoint => {
    let bought = false
    let sold = false
    while (nextTrade < trades.length && sessionDay(trades[nextTrade]!.timestamp) <= date) {
      const tx = trades[nextTrade]!
      calculator.apply(tx)
      if (tx.type === 'BUY') {
        bought = true
        purchases = purchases.plus(new Decimal(tx.qty!).times(tx.price!)).plus(tx.fee)
      } else {
        sold = true
      }
      nextTrade += 1
    }
    const sales = calculator.getSaleRecords()
    for (; nextSale < sales.length; nextSale += 1) realized = realized.plus(sales[nextSale]!.realizedPnL)

    let marketValue = new Decimal(0)
    let costBasis = new Decimal(0)
    for (const track of tracks.values()) {
      while (track.next < track.closes.length && track.closes[track.next]!.date <= date) track.next += 1
    }
    for (const holding of calculator.getHoldings().values()) {
      const track = tracks.get(holding.symbol)!
      const close = track.closes[track.next - 1]?.close ?? holding.avgCost
      marketValue = marketValue.plus(new Decimal(holding.totalShares).times(close))
      costBasis = costBasis.plus(new Decimal(holding.totalShares).times(holding.avgCost))
    }

    return {
      date,
      marketValue: marketValue.toNumber(),
      costBasis: costBasis.toNumber(),
      totalPnL: marketValue.minus(costBasis).plus(realized).toNumber(),
      bought,
      sold
    }
  })

  const last = points.at(-1)!
  return {
    points,
    marketValue: last.marketValue,
    costBasis: last.costBasis,
    unrealizedPnL: new Decimal(last.marketValue).minus(last.costBasis).toNumber(),
    realizedPnL: realized.toNumber(),
    totalPnL: last.totalPnL,
    returnOnPurchases: purchases.gt(0) ? new Decimal(last.totalPnL).dividedBy(purchases).times(100).toNumber() : 0,
    sales: calculator.getSaleRecords().reverse(),
    lastCloses: new Map(
      [...tracks].flatMap(([symbol, { closes }]) => {
        const lastClose = closes.at(-1)
        return lastClose ? [[symbol, lastClose] as const] : []
      })
    )
  }
}

/** 재생한 원장과 API가 계산한 보유 종목이 같은 수량인지 확인한다 (거래 목록이 잘려 오면 다르다) */
export function matchesHoldings(
  transactions: Transaction[],
  holdings: ReadonlyArray<{ symbol: string; shares: number }>
): boolean {
  const replayed = new FifoCalculator().processBuy(transactions)
  return (
    replayed.size === holdings.length &&
    holdings.every(({ symbol, shares }) => Math.abs((replayed.get(symbol)?.totalShares ?? 0) - shares) < 1e-6)
  )
}
