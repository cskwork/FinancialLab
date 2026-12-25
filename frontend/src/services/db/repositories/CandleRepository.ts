/**
 * Candle Repository
 * 번들 샘플 시세 조회 (읽기 전용)
 */

import { db, type Candle } from '../schema'

export class CandleRepository {
  /** 샘플 시세가 있는 심볼 목록 (알파벳순) */
  async listSymbols(): Promise<string[]> {
    return (await db.candles.orderBy('symbol').uniqueKeys()) as string[]
  }

  /** 심볼의 일봉을 날짜순으로 조회 */
  async findBySymbol(symbol: string): Promise<Candle[]> {
    return await db.candles.where('symbol').equals(symbol).sortBy('date')
  }

  /** 샘플 시세의 마지막 거래일. 시세가 없으면 undefined */
  async lastDay(): Promise<string | undefined> {
    return (await db.candles.orderBy('date').last())?.date
  }
}

// Singleton export
export const candleRepository = new CandleRepository()
