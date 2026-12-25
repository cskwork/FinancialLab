/**
 * 예시 기록의 이름과 메모
 * 예시는 처음 만들 때의 화면 언어로 저장한다. 저장된 값은 고치지 않고, 앱이 써 둔 문구와 똑같을 때만 화면에서 지금 언어로 보여 준다.
 * 사용자가 직접 쓴 이름과 메모는 그대로 둔다.
 */

import sampleTransactions from '../../public/data/seeds/sample-transactions.json'

export type SampleLocale = 'ko' | 'en'

export const SAMPLE_NAMES: Record<SampleLocale, { portfolio: string; retirement: string; college: string; starter: string }> = {
  ko: { portfolio: 'FinLab 샘플 포트폴리오 (2024)', retirement: '2045년 은퇴 자금', college: '자녀 대학 등록금', starter: '데모 포트폴리오' },
  en: { portfolio: 'FinLab sample portfolio (2024)', retirement: 'Retirement 2045', college: "Children's college fund", starter: 'Demo Portfolio' }
}

const translations = new Map<string, Record<SampleLocale, string>>()
const pairs = [
  ...(Object.keys(SAMPLE_NAMES.ko) as Array<keyof typeof SAMPLE_NAMES.ko>).map((key) => ({ ko: SAMPLE_NAMES.ko[key], en: SAMPLE_NAMES.en[key] })),
  ...sampleTransactions.transactions.map(({ note, noteEn }) => ({ ko: note, en: noteEn }))
]
for (const pair of pairs) {
  translations.set(pair.ko, pair)
  translations.set(pair.en, pair)
}

export function displaySampleText(text: string, locale: string): string
export function displaySampleText(text: string | undefined, locale: string): string | undefined
export function displaySampleText(text: string | undefined, locale: string): string | undefined {
  return text === undefined ? undefined : (translations.get(text)?.[locale === 'ko' ? 'ko' : 'en'] ?? text)
}
