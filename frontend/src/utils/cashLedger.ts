/**
 * 현금 원장
 * 거래를 원장 순서로 재생하며 거래마다 현금이 얼마나 늘고 줄었는지, 그 뒤 잔액이 얼마인지 계산한다.
 *
 * 입금·출금 금액은 qty × price로 기록한다(이 앱은 price를 1로 쓴다). 둘 다 비어 있으면 금액이 기록되지 않은
 * 거래이므로, 그 거래부터는 잔액을 알 수 없다. 추정하지 않고 null로 남긴다.
 */

import Decimal from 'decimal.js'
import type { Transaction } from '@/services/db/schema'
import { compareLedgerOrder } from './fifoCalculator'

type CashFields = Pick<Transaction, 'type' | 'qty' | 'price' | 'fee'>

export interface CashStep {
  /** 이 거래로 바뀐 현금 (수수료 포함). 알 수 없으면 null */
  change: number | null
  /** 이 거래 뒤의 잔액. 알 수 없으면 null */
  balance: number | null
}

export interface CashLedger {
  steps: Map<number, CashStep>
  deposited: number
  withdrawn: number
  /** 수수료를 뺀 매수·매도 금액 합계 */
  bought: number
  sold: number
  fees: number
  /** 마지막 잔액. 금액이 없는 입출금이 있거나 입출금 기록이 전혀 없으면 null */
  balance: number | null
  /** 금액 없이 기록된 입출금 수 */
  unrecorded: number
  /** 금액이 있는 입출금이 하나라도 있는지 (없으면 현금을 기록하지 않는 원장으로 본다) */
  tracksCash: boolean
  /** 잔액이 처음으로 0 아래로 내려간 거래 */
  firstShortfall: { id: number; balance: number } | null
}

export function isCashMovement(type: Transaction['type']): type is 'DEPOSIT' | 'WITHDRAW' {
  return type === 'DEPOSIT' || type === 'WITHDRAW'
}

/** 수수료를 더하거나 빼기 전의 거래 금액. 금액이 기록되지 않았으면 null */
export function grossAmount({ qty, price }: CashFields): number | null {
  if (qty === undefined && price === undefined) return null
  return new Decimal(qty ?? 1).times(price ?? 1).toNumber()
}

/** 수수료까지 반영해 실제로 오간 금액 (항상 양수 방향). 매수·출금은 수수료를 더하고, 매도·입금은 뺀다. */
export function netAmount(tx: CashFields): number | null {
  const gross = grossAmount(tx)
  if (gross === null) return null
  const outgoing = tx.type === 'BUY' || tx.type === 'WITHDRAW'
  return new Decimal(gross).plus(outgoing ? tx.fee : -tx.fee).toNumber()
}

/** 이 거래가 현금을 얼마나 바꾸는지. 금액을 모르면 null */
export function cashChange(tx: CashFields): number | null {
  const net = netAmount(tx)
  if (net === null) return null
  return tx.type === 'BUY' || tx.type === 'WITHDRAW' ? -net : net
}

/** 위험 지표 API의 cash. 거래가 없으면 0이고, 입출금 금액을 몰라 잔액을 알 수 없으면 null이다. 백엔드 CashLedger와 같은 규칙이다. */
export function cashBalance(transactions: Transaction[]): number | null {
  return transactions.length === 0 ? 0 : buildCashLedger(transactions).balance
}

export function buildCashLedger(transactions: Transaction[]): CashLedger {
  const steps = new Map<number, CashStep>()
  let balance: Decimal | null = new Decimal(0)
  const gross = { DEPOSIT: new Decimal(0), WITHDRAW: new Decimal(0), BUY: new Decimal(0), SELL: new Decimal(0) }
  let fees = new Decimal(0)
  let unrecorded = 0
  let tracksCash = false
  let firstShortfall: CashLedger['firstShortfall'] = null

  for (const tx of transactions.toSorted(compareLedgerOrder)) {
    const change = cashChange(tx)
    fees = fees.plus(tx.fee)
    if (change === null) {
      if (isCashMovement(tx.type)) unrecorded += 1
      balance = null
    } else {
      balance = balance?.plus(change) ?? null
      gross[tx.type] = gross[tx.type].plus(grossAmount(tx)!)
      if (isCashMovement(tx.type)) tracksCash = true
    }
    // 표시 단위(센트) 미만의 음수는 부족으로 보지 않는다
    if (!firstShortfall && balance?.lt(-0.005)) firstShortfall = { id: tx.id!, balance: balance.toNumber() }
    steps.set(tx.id!, { change, balance: balance?.toNumber() ?? null })
  }

  return {
    steps,
    deposited: gross.DEPOSIT.toNumber(),
    withdrawn: gross.WITHDRAW.toNumber(),
    bought: gross.BUY.toNumber(),
    sold: gross.SELL.toNumber(),
    fees: fees.toNumber(),
    balance: tracksCash ? (balance?.toNumber() ?? null) : null,
    unrecorded,
    tracksCash,
    firstShortfall: tracksCash ? firstShortfall : null
  }
}
