import { describe, expect, it } from 'vitest'
import { popoverPosition } from './popoverPosition'

const box = { width: 300, height: 120 }
const phone = { width: 390, height: 844 }
const trigger = (left: number, top: number) => ({ left, top, bottom: top + 44, width: 44 })

describe('popoverPosition', () => {
  it.each([0, 65, 200, 346])('keeps the box inside a phone when the mark is at x=%i', (x) => {
    const { left } = popoverPosition(trigger(x, 130), box, phone)
    expect(left).toBeGreaterThanOrEqual(12)
    expect(left + box.width).toBeLessThanOrEqual(phone.width - 12)
  })

  it('opens below, and above only when there is no room below', () => {
    expect(popoverPosition(trigger(100, 130), box, phone).top).toBe(180)
    expect(popoverPosition(trigger(100, 780), box, phone).top).toBe(654)
    expect(popoverPosition(trigger(100, 60), box, { width: 390, height: 200 }).top).toBe(110)
  })
})
