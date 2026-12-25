import { describe, expect, it } from 'vitest'
import { nearestSlot, timelineBreaks, timelineSlots } from './timeline'

describe('timeline', () => {
  it('keeps weekends and holidays joined and breaks at months without dates', () => {
    expect(timelineBreaks(['2024-03-28', '2024-04-01', '2026-12-25'])).toEqual([2])
    expect(timelineBreaks([])).toEqual([])
  })

  it('spaces sessions evenly and gives a break more room than one session', () => {
    expect(timelineSlots(5, [])).toEqual([0, 0.25, 0.5, 0.75, 1])
    const slots = timelineSlots(60, [59])
    expect(slots.at(-1)).toBeCloseTo(1)
    expect(slots[59]! - slots[58]!).toBeGreaterThan(5 * (slots[1]! - slots[0]!))
    expect(timelineSlots(2, [1])).toEqual([0, 1])
    expect(timelineSlots(1, [])).toEqual([0])
  })

  it('finds the session under the pointer', () => {
    const slots = timelineSlots(60, [59])
    expect(nearestSlot(slots, 2)).toBe(59)
    expect(nearestSlot(slots, -1)).toBe(0)
    expect(nearestSlot(slots, slots[30]!)).toBe(30)
  })
})
