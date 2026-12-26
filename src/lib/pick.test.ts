import { describe, expect, it } from 'vitest'
import { pickTarget, type PlacedMarker, plotGeometry } from './plot.ts'

// Three flat rows at 1000 x 800: y = 24, 372 and 720, so a pointer's nearest row is easy to reason about.
const geo = plotGeometry(1000, 800, 3)
const flat = () => 0
const base = {
  pointerType: 'mouse',
  geo,
  profiles: [flat, flat, flat],
  ends: [1, 1, 1],
  shown: 3,
  current: null as number | null,
  markersOf: (): PlacedMarker[] => [],
}
const marker = (week: number, x: number, y: number, id = `m${week}`): PlacedMarker => ({ week, x, y, id })

describe('pickTarget', () => {
  it('picks the ridge under the pointer', () => {
    expect(pickTarget({ ...base, px: 500, py: 376 })).toEqual({ kind: 'ridge', week: 1 })
  })

  it('is null when no ridge is within reach and nothing else is', () => {
    expect(pickTarget({ ...base, px: 500, py: 250 })).toBeNull()
  })

  it('returns a marker over its ridge, within 14 px for a mouse', () => {
    const m = marker(1, 500, 372)
    const markersOf = (week: number) => (week === 1 ? [m] : [])
    expect(pickTarget({ ...base, markersOf, px: 505, py: 375 })).toEqual({ kind: 'marker', week: 1, marker: m })
  })

  it('returns a marker of a week that was not hovered before (no current week)', () => {
    const m = marker(2, 300, 720)
    const markersOf = (week: number) => (week === 2 ? [m] : [])
    expect(pickTarget({ ...base, current: null, markersOf, px: 300, py: 720 })?.kind).toBe('marker')
  })

  it('uses a wider reach for touch than for a mouse', () => {
    const m = marker(1, 500, 372)
    const markersOf = (week: number) => (week === 1 ? [m] : [])
    const near = { ...base, markersOf, px: 528, py: 372 } // 28 px from the marker: past a mouse's reach, within a finger's
    expect(pickTarget({ ...near, pointerType: 'mouse' })).toEqual({ kind: 'ridge', week: 1 })
    expect(pickTarget({ ...near, pointerType: 'touch' })).toEqual({ kind: 'marker', week: 1, marker: m })
  })

  it('reaches a marker 20 px away with a mouse, and a ridge 20 px away', () => {
    const m = marker(1, 500, 372)
    const markersOf = (week: number) => (week === 1 ? [m] : [])
    expect(pickTarget({ ...base, markersOf, px: 520, py: 372 })).toEqual({ kind: 'marker', week: 1, marker: m })
    expect(pickTarget({ ...base, px: 500, py: 392 })).toEqual({ kind: 'ridge', week: 1 })
  })

  it('picks the nearest of two markers', () => {
    const a = marker(1, 500, 372, 'a')
    const b = marker(1, 508, 372, 'b')
    const markersOf = (week: number) => (week === 1 ? [a, b] : [])
    expect(pickTarget({ ...base, markersOf, px: 507, py: 372 })).toMatchObject({ kind: 'marker', marker: b })
  })

  it('tests pinned markers even when no ridge is in reach', () => {
    const pinned = [marker(0, 700, 200, 'pinned')]
    expect(pickTarget({ ...base, pinned, px: 700, py: 205 })).toMatchObject({ kind: 'marker', marker: pinned[0] })
  })

  it('puts a thread end ahead of a marker', () => {
    const m = marker(1, 500, 372, 'm')
    const end = marker(0, 503, 373, 'end')
    const markersOf = (week: number) => (week === 1 ? [m] : [])
    expect(pickTarget({ ...base, markersOf, threadEnds: [end], px: 501, py: 372 })).toMatchObject({
      kind: 'threadEnd',
      marker: end,
    })
  })

  it('only sees weeks that have drawn in, as hover always did', () => {
    expect(pickTarget({ ...base, shown: 1, px: 500, py: 376 })).toBeNull()
  })

  it('has no line past a week’s end', () => {
    expect(pickTarget({ ...base, ends: [1, 0.4, 1], px: 500, py: 376 })).toBeNull()
  })

  it('keeps the current week while the pointer stays near its line', () => {
    expect(pickTarget({ ...base, current: 1, px: 500, py: 381 })).toEqual({ kind: 'ridge', week: 1 })
  })

  it('skips weeks the caller says are not visible, as if their line were not there', () => {
    expect(pickTarget({ ...base, visible: (week) => week !== 1, px: 500, py: 376 })).toBeNull()
    expect(pickTarget({ ...base, visible: (week) => week === 1, px: 500, py: 376 })).toEqual({ kind: 'ridge', week: 1 })
  })

  describe('where a newer ridge covers an older line', () => {
    // Three rows at y = 24, 372 and 720, the newest (week 2) a tall ridge whose curve is at y = 94 and whose fill runs down
    // to its base at 720, so the line of week 1 at y = 372 is hidden behind it, and week 0's line at 24 is above it.
    const tall = () => 0.2
    const profiles = [flat, flat, tall]

    it('does not pick a line that is hidden under a newer ridge\'s fill', () => {
      expect(pickTarget({ ...base, profiles, px: 500, py: 372 })).toBeNull()
    })

    it('still picks the ridge that covers it, and a line the fill does not reach', () => {
      expect(pickTarget({ ...base, profiles, px: 500, py: 94 })).toEqual({ kind: 'ridge', week: 2 })
      expect(pickTarget({ ...base, profiles, px: 500, py: 24 })).toEqual({ kind: 'ridge', week: 0 })
    })

    it('picks the older line where it rises above the newer one (it is not covered there)', () => {
      const dip = (u: number) => (u < 0.5 ? 0.2 : 0)
      expect(pickTarget({ ...base, profiles: [flat, flat, dip], px: 800, py: 372 })).toEqual({ kind: 'ridge', week: 1 })
    })

    it('does not count a newer week that has no line at the pointer (it ends further left) or has not drawn in', () => {
      expect(pickTarget({ ...base, profiles, ends: [1, 1, 0.4], px: 500, py: 372 })).toEqual({ kind: 'ridge', week: 1 })
      expect(pickTarget({ ...base, profiles, visible: (week) => week !== 2, px: 500, py: 372 })).toEqual({ kind: 'ridge', week: 1 })
    })

    it('drops the current week when something newer comes to cover it, instead of holding on to it', () => {
      expect(pickTarget({ ...base, profiles, current: 1, px: 500, py: 380 })).toBeNull()
    })
  })
})
