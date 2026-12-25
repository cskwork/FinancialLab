import { describe, expect, it } from 'vitest'
import openapi from '../../public/docs/openapi.json'
import { buildUrl, missingParameters, parseSpec, toCurl, type OpenApiSpec } from './openApiSpec'
import { specText } from './apiKorean'

const operations = parseSpec(openapi as unknown as OpenApiSpec)
const operation = (id: string) => operations.find(({ operationId }) => operationId === id)!

describe('openApiSpec', () => {
  it('resolves request schemas into named fields', () => {
    const { bodyFields, needsSession, tag } = operation('createTransaction')
    expect(tag).toBe('Transactions')
    expect(needsSession).toBe(true)
    expect(bodyFields.find(({ name }) => name === 'type')).toMatchObject({ type: 'BUY | SELL | DEPOSIT | WITHDRAW', required: true })
    expect(operation('login').needsSession).toBe(false)
  })

  it('fills the path, encodes values and leaves out blank filters', () => {
    const list = operation('listTransactions')
    expect(buildUrl(list, { id: '3', type: '', symbol: 'BRK B' })).toBe('/v1/portfolios/3/transactions?symbol=BRK+B')
    expect(buildUrl(list, { id: '../4' })).toBe('/v1/portfolios/..%2F4/transactions')
    expect(missingParameters(list, { id: ' ' })).toEqual(['id'])
  })

  it('quotes curl arguments and never prints the token', () => {
    const curl = toCurl(operation('createGoal'), 'http://localhost:8080/', '/v1/portfolios/1/goals', '{"name":"Dad\'s car"}')
    expect(curl).toContain("curl -X POST 'http://localhost:8080/v1/portfolios/1/goals'")
    expect(curl).toContain('Bearer $TOKEN')
    expect(curl).toContain(`'{"name":"Dad'\\''s car"}'`)
  })

  it('has a Korean sentence for every description the playground shows', () => {
    const texts = operations.flatMap((op) => [
      op.description,
      ...[...op.parameters, ...op.bodyFields, ...op.responseFields, ...op.responses].map(({ description }) => description)
    ]).filter(Boolean)
    expect(texts.length).toBeGreaterThan(60)
    expect([...new Set(texts)].filter((text) => !/[가-힣]/.test(specText(text, 'ko')))).toEqual([])
    expect(specText('Oldest first.', 'en')).toBe('Oldest first.')
  })

  it('explains the metric fields a reader cannot check by name', () => {
    const fields = operation('getPortfolioMetrics').responseFields
    expect(fields.find(({ name }) => name === 'cash')).toMatchObject({ type: 'number | null' })
    expect(fields.find(({ name }) => name === 'pnlYTD')!.description).toContain('Not this calendar year')
    expect(operation('getHoldings').responseFields.map(({ name }) => name)).toContain('avgCost')
  })

  it('ignores entries without an operation id', () => {
    expect(parseSpec({ paths: { '/x': { get: { summary: 'x' } } } })).toEqual([])
  })
})
