import { describe, expect, it } from 'vitest'
import openapi from '../../public/docs/openapi.json'
import { buildUrl, missingParameters, parseSpec, toCurl, type OpenApiSpec } from './openApiSpec'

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

  it('ignores entries without an operation id', () => {
    expect(parseSpec({ paths: { '/x': { get: { summary: 'x' } } } })).toEqual([])
  })
})
