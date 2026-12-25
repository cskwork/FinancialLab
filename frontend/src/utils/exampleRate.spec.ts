import { describe, expect, it } from 'vitest'
import { formatWon, usdFromWon, wonFromUsd } from './exampleRate'

describe('example won rate', () => {
  it('returns the won a visitor typed after storing dollars', () => {
    for (const won of [10_000, 70_000, 100_000, 3_000_000, 250_000_000]) expect(wonFromUsd(usdFromWon(won))).toBe(won)
  })

  it('keeps repeated amounts adding up and rounds the estimate', () => {
    expect(usdFromWon(100_000)).toBe(71.4286)
    expect(wonFromUsd(usdFromWon(50_000) * 14)).toBe(700_000)
    expect(formatWon(2142.86)).toBe('3,000,000원')
    expect(formatWon(0)).toBe('0원')
    expect(wonFromUsd(-11.41)).toBe(-16000)
  })
})
