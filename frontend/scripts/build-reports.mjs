/**
 * 문서 화면이 보여 주는 보고서를 실제 빌드 산출물에서 만든다. 수동으로 실행한다 (README의 "보고서 갱신" 참고).
 *
 *   cd backend  && ./mvnw verify javadoc:javadoc
 *   cd frontend && npm test -- --run --reporter=json --outputFile=node_modules/.tmp/vitest.json
 *   cd frontend && node scripts/build-reports.mjs
 *
 * 만드는 파일: src/reports/{summary,tests,coverage}.json, public/docs/apidocs/
 */

import { cpSync, existsSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

const frontend = resolve(import.meta.dirname, '..')
const backendTarget = resolve(frontend, '../backend/target')
const input = {
  jacoco: join(backendTarget, 'site/jacoco/jacoco.xml'),
  surefire: join(backendTarget, 'surefire-reports'),
  javadoc: join(backendTarget, 'reports/apidocs'),
  vitest: join(frontend, 'node_modules/.tmp/vitest.json')
}
const output = { reports: join(frontend, 'src/reports'), apidocs: join(frontend, 'public/docs/apidocs') }

for (const [name, path] of Object.entries(input)) {
  if (!existsSync(path)) throw new Error(`${name} output is missing: ${path}. Run the commands at the top of this script first.`)
}

const attributesOf = (tag) =>
  Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, name, value]) => [name, unescapeXml(value)]))
const unescapeXml = (value) =>
  value.replace(/&(lt|gt|quot|apos|amp|#(\d+));/g, (_, name, code) =>
    code ? String.fromCodePoint(Number(code)) : { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' }[name]
  )
const sum = (items, key) => items.reduce((total, item) => total + item[key], 0)
const day = (path) => statSync(path).mtime.toISOString().slice(0, 10)
const writeJson = (name, value) => writeFileSync(join(output.reports, name), `${JSON.stringify(value, null, 1)}\n`)

// ---------- 테스트 ----------

/** replaysTiesByInsertionOrder → "replays ties by insertion order" */
const sentence = (method) =>
  method.replace(/\(.*?\)/, '').replace(/([a-z\d])([A-Z])/g, '$1 $2').replace(/([a-z])(\d)/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2').replace(/ ([A-Z])(?=[a-z])/g, (_, c) => ` ${c.toLowerCase()}`).replaceAll(' A ', ' a ')

function backendSuites() {
  return readdirSync(input.surefire)
    .filter((file) => /^TEST-.*\.xml$/.test(file))
    .map((file) => {
      const xml = readFileSync(join(input.surefire, file), 'utf8')
      const suite = attributesOf(xml.match(/<testsuite [^>]*>/)[0])
      return {
        name: suite.name.replace('io.github.cskwork.finlab.', ''),
        failed: Number(suite.failures) + Number(suite.errors),
        skipped: Number(suite.skipped),
        cases: [...xml.matchAll(/<testcase [^>]*>/g)].map(([tag]) => sentence(attributesOf(tag).name))
      }
    })
}

function frontendSuites() {
  const { testResults } = JSON.parse(readFileSync(input.vitest, 'utf8'))
  return testResults.map(({ name, assertionResults }) => ({
    name: relative(frontend, name).replace(/^.*?src\//, 'src/'),
    failed: assertionResults.filter(({ status }) => status === 'failed').length,
    skipped: assertionResults.filter(({ status }) => ['pending', 'skipped', 'todo'].includes(status)).length,
    cases: assertionResults.map(({ title }) => title)
  }))
}

function testRun(command, ranOn, suites) {
  return {
    command,
    ranOn,
    total: suites.reduce((total, { cases }) => total + cases.length, 0),
    failed: sum(suites, 'failed'),
    skipped: sum(suites, 'skipped'),
    suites: suites.toSorted((a, b) => (a.name < b.name ? -1 : 1))
  }
}

const tests = {
  backend: testRun('./mvnw verify', day(input.jacoco), backendSuites()),
  frontend: testRun('npm test -- --run', day(input.vitest), frontendSuites())
}

// ---------- 커버리지 ----------

const countersIn = (xml) =>
  Object.fromEntries(
    [...xml.matchAll(/<counter [^>]*>/g)].map(([tag]) => {
      const { type, missed, covered } = attributesOf(tag)
      return [type, { covered: Number(covered), total: Number(covered) + Number(missed) }]
    })
  )

const jacoco = readFileSync(input.jacoco, 'utf8')
const measure = (xml) => {
  const { LINE, BRANCH } = countersIn(xml)
  return { lines: LINE ?? { covered: 0, total: 0 }, branches: BRANCH ?? { covered: 0, total: 0 } }
}
const coverage = {
  ranOn: day(input.jacoco),
  // 보고서 전체의 합계는 마지막 </package> 뒤에 온다
  ...measure(jacoco.slice(jacoco.lastIndexOf('</package>'))),
  packages: [...jacoco.matchAll(/<package name="([^"]+)">(.*?)<\/package>/gs)]
    .map(([, name, body]) => ({
      name: name.replaceAll('/', '.').replace(/^io\.github\.cskwork\.finlab\.?/, '') || 'finlab',
      ...measure(body.slice(body.lastIndexOf('</sourcefile>')))
    }))
    .filter(({ lines }) => lines.total > 0)
    .toSorted((a, b) => (a.name < b.name ? -1 : 1))
}

writeJson('tests.json', tests)
writeJson('coverage.json', coverage)
writeJson('summary.json', {
  backendTests: tests.backend.total,
  frontendTests: tests.frontend.total,
  failed: tests.backend.failed + tests.frontend.failed,
  lines: coverage.lines,
  branches: coverage.branches,
  ranOn: tests.frontend.ranOn > coverage.ranOn ? tests.frontend.ranOn : coverage.ranOn
})

// ---------- Javadoc: CSP(script-src 'self')를 지키도록 인라인 처리기를 파일로 옮기고 계산 용지 색을 입힌다 ----------

const HANDLERS = `
// Added by build-reports.mjs: the generated onclick/onkeydown attributes would be blocked by the site's CSP.
document.addEventListener('click', function (e) {
    var tab = e.target.closest('button[data-show]');
    if (tab) show(tab.dataset.table, tab.dataset.show, Number(tab.dataset.columns));
});
document.addEventListener('keydown', function (e) {
    if (e.target.closest('button[data-show]')) switchTab(e);
});
`

function cleanPage(html, depth) {
  return html
    .replace('<html lang>', '<html lang="en">')
    .replace(/<script type="text\/javascript">.*?<\/script>\n?/gs, '')
    .replace(/<noscript>.*?<\/noscript>\n?/gs, '')
    .replace(/<!-- .*? -->\n?/g, '')
    .replace(/<meta name="(generator|description)"[^>]*>\n?/g, '')
    .replace(/ onkeydown="switchTab\(event\)" onclick="show\('([^']+)', '([^']+)', (\d)\)"/g, ' data-table="$1" data-show="$2" data-columns="$3"')
    .replace(/(<link rel="stylesheet"[^>]*>)/, `$1\n<link rel="stylesheet" type="text/css" href="${'../'.repeat(depth)}finlab.css">`)
    .replace(/(<ul id="navbar-top-firstrow"[^>]*>)/, '$1\n<li><a href="/docs">FinLab docs</a></li>')
}

rmSync(output.apidocs, { recursive: true, force: true })
cpSync(input.javadoc, output.apidocs, { recursive: true })
cpSync(join(frontend, 'scripts/javadoc-theme.css'), join(output.apidocs, 'finlab.css'))

for (const entry of readdirSync(output.apidocs, { recursive: true })) {
  if (!entry.endsWith('.html')) continue
  const path = join(output.apidocs, entry)
  const page = cleanPage(readFileSync(path, 'utf8'), entry.split('/').length - 1)
  const inline = page.match(/<script(?![^>]* src=)[^>]*>|\s(on[a-z]+|style)="/)
  if (inline) throw new Error(`${entry} still has inline code the CSP blocks: ${inline[0]}`)
  writeFileSync(path, page)
}

const script = join(output.apidocs, 'script.js')
writeFileSync(script, readFileSync(script, 'utf8') + HANDLERS)
const style = join(output.apidocs, 'stylesheet.css')
writeFileSync(style, readFileSync(style, 'utf8').replace(/@import url\('resources\/fonts\/dejavu\.css'\);\n/, ''))

console.log(`tests ${tests.backend.total} + ${tests.frontend.total}, lines ${coverage.lines.covered}/${coverage.lines.total}, packages ${coverage.packages.length}`)
