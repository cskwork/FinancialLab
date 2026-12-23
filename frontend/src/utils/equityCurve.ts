/**
 * Equity curve
 * 백테스트 결과(체결 내역)와 종가로 날짜별 평가금액 곡선을 계산하는 순수 함수.
 */

export interface PricePoint {
  date: string // YYYY-MM-DD
  close: number
}

export interface TradePoint {
  date: string
  shares: number
  cost: number
}

export interface EquityPoint {
  date: string
  dcaValue: number
  dcaInvested: number
  lumpValue: number
  lumpInvested: number
}

/**
 * 각 거래일 종가 기준으로 두 전략의 누적 보유 가치를 계산한다.
 * 거래는 해당 날짜 종가에 체결된 것으로 본다 (백테스트와 동일한 가정).
 * startingCapital을 주면 아직 투자하지 않은 돈을 현금으로 평가액에 더한다.
 */
export function buildEquityCurves(
  candles: PricePoint[],
  dcaTrades: TradePoint[],
  lumpTrades: TradePoint[],
  startingCapital = 0
): EquityPoint[] {
  const sortedCandles = candles.toSorted((a, b) => a.date.localeCompare(b.date))
  const dca = dcaTrades.toSorted((a, b) => a.date.localeCompare(b.date))
  const lump = lumpTrades.toSorted((a, b) => a.date.localeCompare(b.date))

  let dcaIdx = 0
  let lumpIdx = 0
  let dcaShares = 0
  let dcaInvested = 0
  let lumpShares = 0
  let lumpInvested = 0

  return sortedCandles.map((candle) => {
    while (dcaIdx < dca.length && dca[dcaIdx]!.date <= candle.date) {
      dcaShares += dca[dcaIdx]!.shares
      dcaInvested += dca[dcaIdx]!.cost
      dcaIdx += 1
    }
    while (lumpIdx < lump.length && lump[lumpIdx]!.date <= candle.date) {
      lumpShares += lump[lumpIdx]!.shares
      lumpInvested += lump[lumpIdx]!.cost
      lumpIdx += 1
    }

    return {
      date: candle.date,
      dcaValue: dcaShares * candle.close + Math.max(0, startingCapital - dcaInvested),
      dcaInvested,
      lumpValue: lumpShares * candle.close + Math.max(0, startingCapital - lumpInvested),
      lumpInvested
    }
  })
}
