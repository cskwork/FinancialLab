/**
 * OpenAPI 명세 읽기
 * 번들 명세(public/docs/openapi.json)를 API 플레이그라운드가 그릴 수 있는 작업 목록으로 바꾸고, 요청을 조립한다.
 */

interface JsonSchema {
  $ref?: string
  type?: string | string[]
  format?: string
  enum?: string[]
  description?: string
  items?: JsonSchema
  properties?: Record<string, JsonSchema>
  required?: string[]
}

interface MediaTypes {
  [mediaType: string]: { schema?: JsonSchema; example?: unknown }
}

interface SpecOperation {
  tags?: string[]
  summary?: string
  description?: string
  operationId?: string
  security?: unknown[]
  parameters?: Array<{ name: string; in: string; required?: boolean; description?: string; schema?: JsonSchema; example?: unknown }>
  requestBody?: { content?: MediaTypes }
  responses?: Record<string, { description?: string; content?: MediaTypes }>
}

export interface OpenApiSpec {
  paths: Record<string, Record<string, SpecOperation>>
  components?: { schemas?: Record<string, JsonSchema> }
}

export interface ApiField {
  name: string
  type: string
  required: boolean
  description: string
}

export interface ApiParameter extends ApiField {
  in: 'path' | 'query'
  options: string[]
  example: string
}

export interface ApiOperation {
  method: string
  path: string
  tag: string
  operationId: string
  summary: string
  description: string
  needsSession: boolean
  parameters: ApiParameter[]
  bodyFields: ApiField[]
  /** 본문을 받지 않는 작업은 undefined */
  bodyExample: unknown
  responses: Array<{ status: string; description: string }>
  /** 성공 응답의 필드. 목록이면 한 항목의 필드다. */
  responseFields: ApiField[]
  responseExample: unknown
}

export function parseSpec(spec: OpenApiSpec): ApiOperation[] {
  const resolve = (schema?: JsonSchema): JsonSchema => {
    const name = schema?.$ref?.split('/').at(-1)
    return (name ? spec.components?.schemas?.[name] : schema) ?? {}
  }

  const itemOf = (schema?: JsonSchema): JsonSchema => {
    const resolved = resolve(schema)
    return resolved.items ? resolve(resolved.items) : resolved
  }

  return Object.entries(spec.paths).flatMap(([path, methods]) =>
    Object.entries(methods).flatMap(([method, operation]): ApiOperation[] => {
      if (!operation.operationId) return []
      const body = operation.requestBody?.content?.['application/json']
      const responses = Object.entries(operation.responses ?? {})
      const success = responses.find(([status]) => status.startsWith('2'))?.[1]
      return [
        {
          method: method.toUpperCase(),
          path,
          tag: operation.tags?.[0] ?? '',
          operationId: operation.operationId,
          summary: operation.summary ?? operation.operationId,
          description: operation.description ?? '',
          needsSession: operation.security?.length !== 0,
          parameters: (operation.parameters ?? []).map((parameter) => ({
            name: parameter.name,
            in: parameter.in === 'path' ? 'path' : 'query',
            type: typeName(parameter.schema),
            required: parameter.required ?? false,
            description: parameter.description ?? '',
            options: parameter.schema?.enum ?? [],
            example: parameter.example === undefined ? '' : String(parameter.example)
          })),
          bodyFields: fieldsOf(resolve(body?.schema)),
          bodyExample: operation.requestBody ? (body?.example ?? {}) : undefined,
          responses: responses.map(([status, response]) => ({ status, description: response.description ?? '' })),
          responseFields: fieldsOf(itemOf(success?.content?.['application/json']?.schema)),
          responseExample: success?.content?.['application/json']?.example
        }
      ]
    })
  )
}

function fieldsOf(schema: JsonSchema): ApiField[] {
  return Object.entries(schema.properties ?? {}).map(([name, property]) => ({
    name,
    type: typeName(property),
    required: schema.required?.includes(name) ?? false,
    description: property.description ?? ''
  }))
}

function typeName(schema: JsonSchema = {}): string {
  if (schema.enum) return schema.enum.join(' | ')
  const type = Array.isArray(schema.type) ? schema.type.join(' | ') : schema.type
  return schema.format ?? type ?? 'any'
}

/**
 * 저장된 기록을 그대로 다시 쓰는 요청 본문. 고를 필드는 예시가 아니라 명세의 필드 목록에서 정한다.
 * 예시는 선택 필드(계획의 endDate 등)를 생략할 수 있고, 전체를 교체하는 PUT은 빠진 필드를 지우기 때문이다.
 */
export function bodyFromRecord({ bodyFields }: ApiOperation, record: object): Record<string, unknown> {
  const stored = record as Record<string, unknown>
  return Object.fromEntries(bodyFields.filter(({ name }) => stored[name] != null).map(({ name }) => [name, stored[name]]))
}

/** 비어 있는 필수 매개변수의 이름 */
export function missingParameters(operation: ApiOperation, values: Record<string, string>): string[] {
  return operation.parameters.filter(({ name, required }) => required && !values[name]?.trim()).map(({ name }) => name)
}

/** 경로 변수와 쿼리를 채운 주소. 비운 선택 매개변수는 넣지 않는다. */
export function buildUrl(operation: ApiOperation, values: Record<string, string>): string {
  const query = new URLSearchParams()
  let path = operation.path
  for (const parameter of operation.parameters) {
    const value = values[parameter.name]?.trim() ?? ''
    if (parameter.in === 'path') path = path.replace(`{${parameter.name}}`, encodeURIComponent(value))
    else if (value) query.set(parameter.name, value)
  }
  return query.size > 0 ? `${path}?${query}` : path
}

/** 같은 요청을 터미널에서 보내는 명령. 토큰은 값 대신 $TOKEN으로 남긴다. */
export function toCurl(operation: ApiOperation, baseUrl: string, url: string, body: string | undefined): string {
  const quote = (value: string) => `'${value.replaceAll("'", "'\\''")}'`
  return [
    `curl -X ${operation.method} ${quote(`${baseUrl.replace(/\/$/, '')}${url}`)}`,
    ...(operation.needsSession ? ['  -H "Authorization: Bearer $TOKEN"'] : []),
    ...(body === undefined ? [] : ["  -H 'Content-Type: application/json'", `  -d ${quote(body)}`])
  ].join(' \\\n')
}
