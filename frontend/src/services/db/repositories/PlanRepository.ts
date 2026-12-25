/**
 * Plan Repository
 * 적립식 투자 계획 데이터 접근 계층
 */

import { normalizeSymbol } from '@/utils/symbol'
import { db, type Plan } from '../schema'

export class PlanRepository {
  async findByPortfolioId(portfolioId: number): Promise<Plan[]> {
    const rows = await db.plans.where('portfolioId').equals(portfolioId).toArray()
    // 이전 버전이 입력한 그대로 저장한 심볼을 읽을 때 맞춘다
    return rows.map((row) => ({ ...row, symbol: normalizeSymbol(row.symbol) }))
  }

  async findById(id: number): Promise<Plan | undefined> {
    const row = await db.plans.get(id)
    return row && { ...row, symbol: normalizeSymbol(row.symbol) }
  }

  async create(plan: Omit<Plan, 'id'>): Promise<number> {
    const id = await db.plans.add(plan)
    return id as number
  }

  async update(id: number, updates: Partial<Omit<Plan, 'id'>>): Promise<number> {
    return await db.plans.update(id, updates)
  }

  async delete(id: number): Promise<void> {
    await db.plans.delete(id)
  }
}

export const planRepository = new PlanRepository()
