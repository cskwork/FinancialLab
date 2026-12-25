/**
 * 거래일 축의 빈 구간
 * 차트는 거래일을 같은 간격으로 놓는다. 며칠씩 쉬는 주말과 달리 몇 달이 비면 이어진 기간처럼 보이므로 축을 끊어 표시한다.
 */

/** 이보다 길게 비면 끊긴 구간으로 본다. 연휴가 낀 주말보다 넉넉하다. */
const BREAK_DAYS = 14
/** 끊긴 구간이 차지하는 폭 (축 전체 대비) */
const BREAK_SHARE = 0.12

/** 앞 날짜와 이어지지 않는 날짜의 위치 */
export function timelineBreaks(dates: string[]): number[] {
  return dates.flatMap((date, i) => (i > 0 && (Date.parse(date) - Date.parse(dates[i - 1]!)) / 86_400_000 > BREAK_DAYS ? [i] : []))
}

/** 날짜마다의 가로 자리 (0부터 1까지) */
export function timelineSlots(count: number, breaks: number[]): number[] {
  const gaps = count - 1
  if (gaps <= 0) return Array.from({ length: count }, () => 0)
  const steps = gaps - breaks.length
  // 거래일보다 빈 구간이 많아도 거래일 자리가 남도록 전체의 60%까지만 쓴다
  const breakWidth = steps === 0 ? 1 / gaps : Math.min(BREAK_SHARE, 0.6 / Math.max(breaks.length, 1))
  const step = steps === 0 ? 0 : (1 - breakWidth * breaks.length) / steps
  let at = 0
  return Array.from({ length: count }, (_, i) => {
    if (i > 0) at += breaks.includes(i) ? breakWidth : step
    return at
  })
}

export function nearestSlot(slots: number[], ratio: number): number {
  return slots.reduce((best, slot, i) => (Math.abs(slot - ratio) < Math.abs(slots[best]! - ratio) ? i : best), 0)
}
