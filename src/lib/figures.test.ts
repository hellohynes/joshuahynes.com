import { describe, expect, it } from 'vitest'
import { dayFigures, dayTitle, weekFigures } from './figures.ts'

const week = { start: '2026-10-25', days: [0, 4, 9, 1, 1, 4, 0] as (number | null)[], prs: 3, documents: 12 as number | null }

describe('dayTitle', () => {
  it('is the date of the day within the week (Sunday is 0), across a month end', () => {
    expect(dayTitle('2026-10-25', 0)).toBe('Oct 25, 2026')
    expect(dayTitle('2026-10-25', 6)).toBe('Oct 31, 2026')
    expect(dayTitle('2026-10-25', 7)).toBe('Nov 1, 2026')
  })
})

describe('dayFigures', () => {
  it('gives the day its own contributions and says the pull requests and documents are the week’s', () => {
    expect(dayFigures(week, 2)).toEqual([
      { icon: 'commit', text: '9 contributions' },
      { icon: 'pull-request', text: '3 pull requests this week' },
      { icon: 'document', text: '12 agent documents this week' },
    ])
  })

  it('uses the singular, and keeps a quiet day at 0', () => {
    expect(dayFigures({ ...week, prs: 1, documents: 1 }, 3).map((f) => f.text)).toEqual(['1 contribution', '1 pull request this week', '1 agent document this week'])
    expect(dayFigures(week, 0)[0].text).toBe('0 contributions')
  })

  it('leaves out documents where they were not counted, and counts a day not yet recorded as 0', () => {
    const early = { ...week, documents: null, days: [1, null, null, null, null, null, null] }
    expect(dayFigures(early, 4).map((f) => f.icon)).toEqual(['commit', 'pull-request'])
    expect(dayFigures(early, 4)[0].text).toBe('0 contributions')
  })
})

describe('weekFigures', () => {
  it('totals the week’s contributions beside its pull requests and documents', () => {
    expect(weekFigures(week)).toEqual([
      { icon: 'commit', text: '19 contributions' },
      { icon: 'pull-request', text: '3 pull requests' },
      { icon: 'document', text: '12 agent documents' },
    ])
  })

  it('leaves out documents where they were not counted', () => {
    expect(weekFigures({ ...week, documents: null }).map((f) => f.icon)).toEqual(['commit', 'pull-request'])
  })
})
