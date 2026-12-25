/**
 * 거래 입력 초안
 * 입력 폼의 값과 API 요청 사이의 변환 규칙. 유형에 맞지 않는 칸에 남은 값은 요청에 넣지 않는다.
 */

import Decimal from 'decimal.js'
import type { CreateTransactionRequest, TransactionResponse } from '@/services/api/schemas'
import type { Candle, Transaction } from '@/services/db/schema'
import { grossAmount, isCashMovement, netAmount } from './cashLedger'
import { toDateTimeLocalValue } from './dateInput'

/** 비운 숫자 칸은 v-model.number에서 ''가 된다 */
type NumberInput = number | '' | undefined

export interface TransactionDraft {
  type: CreateTransactionRequest['type']
  symbol: string
  qty: NumberInput
  price: NumberInput
  /** 입금·출금 금액 */
  amount: NumberInput
  fee: NumberInput
  /** datetime-local 값 (사용자 시간대) */
  timestamp: string
  note: string
}

/**
 * 새 거래의 기본 시각: 샘플 시세의 마지막 날. 오늘로 두면 시세가 없는 몇 년 뒤의 거래가 된다.
 * 이미 그보다 늦은 거래가 있으면 그 거래와 같은 시각이다. 그래야 방금 산 주식을 바로 팔 수 있다 (같은 시각이면 기록한 순서로 계산한다).
 */
export function defaultTradeTime(lastPriceDay: string | undefined, transactions: Pick<Transaction, 'timestamp'>[], now = new Date()): Date {
  if (!lastPriceDay) return now
  const latest = Math.max(...transactions.map(({ timestamp }) => timestamp.getTime()), -Infinity)
  const lastDay = new Date(`${lastPriceDay}T10:00`)
  return latest > lastDay.getTime() ? new Date(latest) : lastDay
}

export function emptyDraft(at = new Date()): TransactionDraft {
  return { type: 'BUY', symbol: '', qty: undefined, price: undefined, amount: undefined, fee: 0, timestamp: toDateTimeLocalValue(at), note: '' }
}

// 입력 칸이 받는 소수 자릿수 (TransactionForm의 step과 같다). CSV로 들어온 값은 이보다 잘 수 있다
const QTY_PLACES = 8
const PRICE_PLACES = 4
const CASH_PLACES = 2

const rounded = (value: number | null | undefined, places: number) =>
  value == null ? undefined : new Decimal(value).toDecimalPlaces(places).toNumber()

const toNumber = (value: NumberInput) => (typeof value === 'number' ? value : undefined)

function amounts(draft: TransactionDraft) {
  return isCashMovement(draft.type)
    ? { qty: toNumber(draft.amount), price: toNumber(draft.amount) === undefined ? undefined : 1 }
    : { qty: toNumber(draft.qty), price: toNumber(draft.price) }
}

export function toTransactionRequest(draft: TransactionDraft, portfolioId: number): CreateTransactionRequest {
  return {
    portfolioId,
    type: draft.type,
    symbol: isCashMovement(draft.type) ? undefined : draft.symbol.trim() || undefined,
    ...amounts(draft),
    fee: toNumber(draft.fee) ?? 0,
    timestamp: new Date(draft.timestamp).toISOString(),
    note: draft.note || undefined
  }
}

/** 수수료를 반영한 합계. 숫자가 다 채워지지 않았으면 null */
export function draftTotal(draft: TransactionDraft): number | null {
  const { qty, price } = amounts(draft)
  if (qty === undefined || price === undefined) return null
  return netAmount({ type: draft.type, qty, price, fee: toNumber(draft.fee) ?? 0 })
}

/** 기존 거래를 베껴 새 거래를 입력할 때의 초안. 원래 시각을 유지해 날짜만 고치면 되게 한다. */
export function draftFromTransaction(tx: TransactionResponse): TransactionDraft {
  const cash = isCashMovement(tx.type)
  return {
    type: tx.type,
    symbol: tx.symbol ?? '',
    qty: cash ? undefined : rounded(tx.qty, QTY_PLACES),
    price: cash ? undefined : rounded(tx.price, PRICE_PLACES),
    amount: cash ? rounded(grossAmount(tx), CASH_PLACES) : undefined,
    fee: rounded(tx.fee, CASH_PLACES),
    timestamp: toDateTimeLocalValue(new Date(tx.timestamp)),
    note: tx.note ?? ''
  }
}

/** 그 시각까지 산 주식에서 판 주식을 뺀 수. 매도 수량의 상한을 안내할 때 쓴다. */
export function sharesHeldAt(transactions: Transaction[], symbol: string, at: Date): number {
  return transactions
    .filter((tx) => tx.symbol === symbol && tx.timestamp <= at)
    .reduce((shares, tx) => {
      if (tx.type === 'BUY') return shares.plus(tx.qty ?? 0)
      return tx.type === 'SELL' ? shares.minus(tx.qty ?? 0) : shares
    }, new Decimal(0))
    .toNumber()
}

/** 그날 또는 그 전 마지막 거래일의 일봉. candles는 날짜순이어야 한다. */
export function closeOnOrBefore(candles: Candle[], day: string): Candle | undefined {
  return candles.findLast((candle) => candle.date <= day)
}
