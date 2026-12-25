/**
 * 원화 어림값
 * 기록과 계산은 모두 달러로 한다. 한국어 화면에서만 고정한 예시 환율로 원화를 받고 어림값을 보여 준다.
 * 실제 환율이 아니므로 화면에는 언제나 '예시 환율'이라고 적는다.
 */

import Decimal from 'decimal.js'

export const EXAMPLE_KRW_PER_USD = 1400

/** 달러로 저장하면서 생기는 작은 오차가 보이지 않도록 100원 단위로 어림한다 */
export function wonFromUsd(usd: number): number {
  const unit = Math.abs(usd) * EXAMPLE_KRW_PER_USD < 1000 ? 10 : 100
  return new Decimal(usd).times(EXAMPLE_KRW_PER_USD).dividedBy(unit).round().times(unit).toNumber()
}

/** 원으로 적은 금액을 달러로 바꾼다 (API가 받는 소수 넷째 자리까지). 센트에서 끊으면 5만 원씩 14번이 699,900원이 된다. */
export function usdFromWon(won: number): number {
  return new Decimal(won).dividedBy(EXAMPLE_KRW_PER_USD).toDecimalPlaces(4).toNumber()
}

export function formatWon(usd: number): string {
  return `${wonFromUsd(usd).toLocaleString('ko-KR')}원`
}

export function formatSignedWon(usd: number): string {
  return `${usd > 0 ? '+' : ''}${formatWon(usd)}`
}
