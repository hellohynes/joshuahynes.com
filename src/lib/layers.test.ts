import { describe, expect, it } from 'vitest'
import { bucketOf, MARKER_GAP, placeMarkers, songItemsFrom } from './layers.ts'

const WEEKS = ['2026-10-04', '2026-10-11', '2026-10-18']

describe('bucketOf', () => {
  it('gives the week index and the day of the week (Sunday is 0)', () => {
    expect(bucketOf('2026-10-04', WEEKS)).toEqual({ kind: 'week', index: 0, day: 0 })
    expect(bucketOf('2026-10-17', WEEKS)).toEqual({ kind: 'week', index: 1, day: 6 })
    expect(bucketOf('2026-10-24', WEEKS)).toEqual({ kind: 'week', index: 2, day: 6 })
  })

  it('is null before the first week and after the last', () => {
    expect(bucketOf('2026-10-03', WEEKS)).toBeNull()
    expect(bucketOf('2026-10-25', WEEKS)).toBeNull()
  })

  it('is null for a date that is not YYYY-MM-DD', () => {
    expect(bucketOf('October 4', WEEKS)).toBeNull()
    expect(bucketOf('', WEEKS)).toBeNull()
  })
})

describe('placeMarkers', () => {
  const gaps = (us: number[]) => [...us].sort((a, b) => a - b).flatMap((u, i, all) => (i ? [u - all[i - 1]] : []))

  it('centres a lone marker on its day', () => {
    expect(placeMarkers([2], 800, 1)).toEqual([(2 + 0.5) / 7])
  })

  it('leaves markers on different days where their days are', () => {
    const us = placeMarkers([0, 3, 6], 800, 1)
    expect(us).toEqual([0.5 / 7, 3.5 / 7, 6.5 / 7])
  })

  it('spreads a crowded day with at least the minimum gap, all inside the line (12 songs at 375 px)', () => {
    const width = 375
    const us = placeMarkers(Array(12).fill(4), width, 1)
    for (const gap of gaps(us)) expect(gap * width).toBeGreaterThanOrEqual(MARKER_GAP - 1e-9)
    for (const u of us) {
      expect(u).toBeGreaterThanOrEqual(0)
      expect(u).toBeLessThanOrEqual(1)
    }
  })

  it('clamps markers past the line end back onto it, keeping the gap', () => {
    const width = 800
    const end = 0.5
    const us = placeMarkers([6, 6], width, end)
    for (const u of us) expect(u).toBeLessThanOrEqual(end + 1e-12)
    expect(Math.max(...us)).toBeCloseTo(end)
    for (const gap of gaps(us)) expect(gap * width).toBeGreaterThanOrEqual(MARKER_GAP - 1e-9)
  })

  it('returns positions in the order the days were given', () => {
    const us = placeMarkers([5, 1], 800, 1)
    expect(us[0]).toBeGreaterThan(us[1])
  })

  it('fits the gap times 12 songs within the line at 375 px', () => {
    expect(12 * MARKER_GAP).toBeLessThanOrEqual(375)
  })
})

describe('songItemsFrom', () => {
  const row = (over: Record<string, unknown>) => ({
    playlistYear: 2026,
    order: 1,
    name: 'A Song',
    artist: 'An Artist',
    album: 'An Album',
    dateAdded: '2026-10-05',
    libraryDateAdded: '2020-01-01',
    estimatedYearPosition: 0.5,
    ...over,
  })

  it('keeps only id, date, label, by, album and the playlist note', () => {
    const [item] = songItemsFrom([row({})], '2026-10-04')
    expect(Object.keys(item).sort()).toEqual(['album', 'by', 'date', 'detail', 'id', 'label'])
    expect(item).toEqual({
      id: '2026-1',
      date: '2026-10-05',
      label: 'A Song',
      by: 'An Artist',
      album: 'An Album',
      detail: 'Added to my 2026 playlist',
    })
  })

  it('adds a cover only when the album has one', () => {
    const coverOf = (album: string) => (album === 'An Album' ? 'abc.jpg' : undefined)
    const items = songItemsFrom([row({ order: 1 }), row({ order: 2, album: 'No Art' })], '2026-10-04', coverOf)
    expect(items[0].cover).toBe('abc.jpg')
    expect('cover' in items[1]).toBe(false)
  })

  it('drops songs without a date and songs before the first ridge week', () => {
    const items = songItemsFrom(
      [row({ order: 1, dateAdded: null }), row({ order: 2, dateAdded: '2026-10-03' }), row({ order: 3 })],
      '2026-10-04',
    )
    expect(items.map((i) => i.id)).toEqual(['2026-3'])
  })

  it('keeps several songs on one day and sorts by date then id', () => {
    const items = songItemsFrom(
      [row({ order: 2, dateAdded: '2026-10-06' }), row({ order: 1, dateAdded: '2026-10-06' }), row({ order: 3, dateAdded: '2026-10-05' })],
      '2026-10-04',
    )
    expect(items.map((i) => i.id)).toEqual(['2026-3', '2026-1', '2026-2'])
  })

  it('never carries a play count or any other field through', () => {
    const [item] = songItemsFrom([row({ plays: 99, playCount: 4, rating: 5 })], '2026-10-04')
    expect(Object.keys(item).join(' ')).not.toMatch(/play|rating/i)
    expect(Object.values(item)).not.toContain(99)
  })
})
