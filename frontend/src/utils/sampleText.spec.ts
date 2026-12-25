import { describe, expect, it } from 'vitest'
import { displaySampleText } from './sampleText'

describe('displaySampleText', () => {
  it('shows the app\'s own sample wording in the current language', () => {
    expect(displaySampleText('Retirement 2045', 'ko')).toBe('2045년 은퇴 자금')
    expect(displaySampleText('FinLab 샘플 포트폴리오 (2024)', 'en')).toBe('FinLab sample portfolio (2024)')
    expect(displaySampleText('First deposit', 'ko')).toBe('첫 입금')
    expect(displaySampleText('첫 입금', 'ko')).toBe('첫 입금')
  })

  it('leaves everything a visitor wrote as it is', () => {
    expect(displaySampleText('Retirement 2050', 'ko')).toBe('Retirement 2050')
    expect(displaySampleText('내 집 마련', 'en')).toBe('내 집 마련')
    expect(displaySampleText(undefined, 'ko')).toBeUndefined()
  })
})
