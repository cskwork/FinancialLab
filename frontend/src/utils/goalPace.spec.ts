import { describe, expect, it } from 'vitest'
import { goalPace } from './goalPace'

const today = new Date(2024, 0, 15)

describe('goalPace', () => {
  it('splits what is left over whole months, with no assumed growth', () => {
    expect(goalPace(400, 1000, new Date('2024-07-15'), today)).toEqual({ status: 'saving', remaining: 600, monthsLeft: 6, perMonth: 100 })
    expect(goalPace(400, 1000, new Date('2024-07-14'), today)).toMatchObject({ monthsLeft: 5, perMonth: 120 })
  })

  it('asks for everything when less than a month is left, including today', () => {
    expect(goalPace(0, 90, new Date('2024-01-15'), today)).toMatchObject({ status: 'saving', monthsLeft: 1, perMonth: 90 })
  })

  it('separates a reached goal from a missed one', () => {
    expect(goalPace(1000, 1000, new Date('2020-01-01'), today)).toEqual({ status: 'reached' })
    expect(goalPace(10, 1000, new Date('2024-01-14'), today)).toEqual({ status: 'overdue', remaining: 990 })
  })
})
