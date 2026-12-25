import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import router, { routes } from './router'

const { rewrites } = JSON.parse(readFileSync(resolve(process.cwd(), '../vercel.json'), 'utf8')) as {
  rewrites: Array<{ source: string; destination: string }>
}
const servesApp = (path: string) =>
  path === '/' || rewrites.some(({ source, destination }) => destination === '/index.html' && new RegExp(`^${source}$`).test(path))

describe('addresses', () => {
  const pages = routes.filter(({ name }) => name !== 'not-found')

  it.each(pages.flatMap(({ path, alias }) => [path, alias ?? []].flat()))('the server opens the app at %s', (path) => {
    expect(servesApp(path)).toBe(true)
  })

  it.each(['/nope', '/dashboard/nope', '/docs/nope'])('leaves %s to the not-found page', (path) => {
    expect(servesApp(path)).toBe(false)
    expect(router.resolve(path).name).toBe('not-found')
  })

  it('keeps the addresses the first docs page linked to', () => {
    expect(router.resolve('/docs/tests/index.html').name).toBe('docs-tests')
    expect(router.resolve('/docs/coverage/index.html').name).toBe('docs-coverage')
  })
})
