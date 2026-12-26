import { describe, expect, it } from 'vitest'
import { type Layer, markersByWeek } from './layers.ts'

const WEEKS = ['2026-10-04', '2026-10-11', '2026-10-18']
const item = (id: string, date: string) => ({ id, date, label: id, by: 'x' })

describe('markersByWeek', () => {
  const songs: Layer = {
    id: 'songs',
    label: 'Songs',
    items: [item('a', '2026-10-12'), item('b', '2026-10-05'), item('c', '2026-10-12'), item('late', '2026-11-30'), item('early', '2026-09-01')],
  }

  it('puts each item on its week, with its day, and leaves out items outside the weeks', () => {
    const byWeek = markersByWeek([songs], WEEKS)
    expect(byWeek).toHaveLength(3)
    expect(byWeek[0].map((m) => [m.item.id, m.day])).toEqual([['b', 1]])
    expect(byWeek[1].map((m) => [m.item.id, m.day])).toEqual([['a', 1], ['c', 1]])
    expect(byWeek[2]).toEqual([])
  })

  it('tags every marker with its layer and week', () => {
    const [marker] = markersByWeek([songs], WEEKS)[0]
    expect(marker).toMatchObject({ layerId: 'songs', week: 0 })
  })

  it('merges several layers, ordered by day within a week', () => {
    const other: Layer = { id: 'reading', label: 'Reading', items: [item('book', '2026-10-11')] }
    const byWeek = markersByWeek([songs, other], WEEKS)
    expect(byWeek[1].map((m) => m.item.id)).toEqual(['book', 'a', 'c'])
    expect(byWeek[1].map((m) => m.layerId)).toEqual(['reading', 'songs', 'songs'])
  })
})
