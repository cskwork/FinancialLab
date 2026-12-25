/**
 * API 플레이그라운드 실행기
 * 명세의 작업 하나를 현재 백엔드(브라우저 안의 mock 또는 live 서버)에 보내고, 성공과 실패를 모두 HTTP 응답 모양으로 돌려준다.
 */

import { apiClient } from './apiClient'
import type { ApiResponse } from './mockClient'
import type { ApiOperation } from '@/utils/openApiSpec'

export interface PlaygroundSession {
  userId: number
  token: string
}

export interface PlaygroundRequest {
  operation: ApiOperation
  url: string
  params: Record<string, string>
  body: unknown
}

export interface PlaygroundResponse {
  status: number
  body: unknown
}

interface CallContext {
  id: number
  userId: number
  token: string | null
  params: Record<string, string>
  // 플레이그라운드는 잘못된 본문도 그대로 보내 검증 오류를 보여준다
  body: any
}

type MockCall = (context: CallContext) => Promise<ApiResponse<unknown>>

const MOCK_CALLS: Record<string, MockCall> = {
  login: ({ body }) => apiClient.login(body),
  listPortfolios: ({ userId, token }) => apiClient.getPortfolios(userId, token),
  createPortfolio: ({ body, userId, token }) => apiClient.createPortfolio(userId, body, token),
  getPortfolio: ({ id, token }) => apiClient.getPortfolio(id, token),
  updatePortfolio: ({ id, body, token }) => apiClient.updatePortfolio(id, body, token),
  deletePortfolio: ({ id, token }) => apiClient.deletePortfolio(id, token),
  listTransactions: ({ id, params, token }) => apiClient.getTransactions(id, token, { portfolioId: id, ...filled(params) }),
  createTransaction: ({ id, body, token }) => apiClient.createTransaction({ portfolioId: id, ...body }, token),
  deleteTransaction: ({ id, token }) => apiClient.deleteTransaction(id, token),
  getHoldings: ({ id, token }) => apiClient.getHoldings(id, token),
  getPortfolioMetrics: ({ id, token }) => apiClient.getPortfolioMetrics(id, token),
  getMarketData: ({ params, token }) => apiClient.getMarketData({ symbol: params.symbol ?? '', ...filled(params) }, token),
  listGoals: ({ id, token }) => apiClient.getGoals(id, token),
  createGoal: ({ id, body, token }) => apiClient.createGoal({ portfolioId: id, ...body }, token),
  updateGoal: ({ id, body, token }) => apiClient.updateGoal(id, body, token),
  deleteGoal: ({ id, token }) => apiClient.deleteGoal(id, token),
  listPlans: ({ id, token }) => apiClient.getPlans(id, token),
  createPlan: ({ id, body, token }) => apiClient.createPlan({ portfolioId: id, ...body }, token),
  updatePlan: ({ id, body, token }) => apiClient.updatePlan(id, body, token),
  deletePlan: ({ id, token }) => apiClient.deletePlan(id, token)
}

const STATUS_BY_CODE: Record<string, number> = { VALIDATION_ERROR: 400, UNAUTHORIZED: 401, NOT_FOUND: 404 }

function filled(params: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(params).filter(([, value]) => value.trim() !== ''))
}

const failure = (code: string, message: string): PlaygroundResponse => ({
  status: STATUS_BY_CODE[code] ?? 500,
  body: { code, message }
})

export function isMockable(operationId: string): boolean {
  return operationId in MOCK_CALLS
}

export async function callMock(request: PlaygroundRequest, session: PlaygroundSession | null): Promise<PlaygroundResponse> {
  const { operation, params, body } = request
  const call = MOCK_CALLS[operation.operationId]
  if (!call) return failure('NOT_FOUND', `${operation.operationId} is not available in mock mode`)
  if (operation.needsSession && !session) return failure('UNAUTHORIZED', 'Sign in first')

  const id = Number(params.id)
  if (params.id !== undefined && !Number.isInteger(id)) return failure('VALIDATION_ERROR', 'id must be an integer')
  // 서버는 포트폴리오를 먼저 찾아보고 없거나 남의 것이면 404를 준다. mock 저장소도 같은 순서로 확인한다.
  if (/^\/v1\/(portfolios\/\{id\}|metrics\/portfolio\/)/.test(operation.path)) {
    const owned = await apiClient.getPortfolio(id, session?.token)
    if (!owned.success || owned.data?.userId !== session?.userId) return failure('NOT_FOUND', 'Resource not found')
  }
  const bodyPortfolioId = (body as { portfolioId?: unknown } | null)?.portfolioId
  if (operation.method === 'POST' && bodyPortfolioId !== undefined && bodyPortfolioId !== id) {
    return failure('VALIDATION_ERROR', 'portfolioId must match the path')
  }

  const result = await call({ id, userId: session?.userId ?? 0, token: session?.token ?? null, params, body })
  if (!result.success) {
    const error = result.error ?? { code: 'INTERNAL_ERROR', message: 'Unknown error' }
    return { status: STATUS_BY_CODE[error.code] ?? 500, body: error }
  }
  const okStatus = Number(operation.responses.find(({ status }) => status.startsWith('2'))?.status ?? 200)
  // 삭제 작업은 서버와 같은 본문을 돌려준다
  return { status: okStatus, body: result.data ?? { success: true } }
}

export async function callLive(
  { operation, url, body }: PlaygroundRequest,
  baseUrl: string,
  session: PlaygroundSession | null
): Promise<PlaygroundResponse> {
  const response = await fetch(`${baseUrl.replace(/\/$/, '')}${url}`, {
    method: operation.method,
    headers: {
      'Content-Type': 'application/json',
      ...(session ? { Authorization: `Bearer ${session.token}` } : {})
    },
    body: body === undefined ? undefined : JSON.stringify(body)
  })
  const text = await response.text()
  let parsed: unknown = text
  try {
    parsed = JSON.parse(text)
  } catch {
    // 프록시 오류 화면처럼 JSON이 아닌 응답은 원문을 보여준다
  }
  return { status: response.status, body: parsed }
}
