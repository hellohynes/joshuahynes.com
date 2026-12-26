import { describe, expect, it } from 'vitest'
import type { LayerMarker } from './layers.ts'
import { arcControl, endReveal, quadPoint, THREAD_CLICKABLE_AT, THREAD_MS, THREAD_STAGGER_MS, threadPartners, threadProgress } from './threads.ts'

const marker = (id: string, week: number, layerId = 'songs'): LayerMarker => ({
  layerId,
  week,
  day: 1,
  item: { id, date: '2026-01-01', label: id, by: id },
})
// The thread key of a marker: its id up to the first dash ("a-1" and "a-2" are the same artist).
const keyOf = (m: LayerMarker) => (m.item.id.startsWith('solo') ? null : m.item.id.split('-')[0])

const byWeek = [
  [marker('a-1', 0), marker('b-1', 0)],
  [marker('a-2', 1), marker('solo-1', 1)],
  [marker('a-3', 2, 'reading'), marker('b-2', 2)],
  [marker('a-4', 3)],
]

describe('threadPartners', () => {
  it('finds the same artist in other weeks of the same layer, and nothing else', () => {
    const ids = threadPartners('a-1', byWeek, keyOf).map((m) => m.item.id)
    expect(ids).toEqual(['a-2', 'a-4'])
  })

  it('leaves out the song itself and songs in its own week', () => {
    const twoInAWeek = [[marker('a-1', 0), marker('a-5', 0)], [marker('a-2', 1)]]
    expect(threadPartners('a-1', twoInAWeek, keyOf).map((m) => m.item.id)).toEqual(['a-2'])
  })

  it('has no partners for a song with no key or no other song', () => {
    expect(threadPartners('solo-1', byWeek, keyOf)).toEqual([])
    expect(threadPartners('b-1', [[marker('b-1', 0)]], keyOf)).toEqual([])
  })

  it('does not mix layers', () => {
    expect(threadPartners('a-3', byWeek, keyOf)).toEqual([])
  })

  it('is empty for an id that is not on any ridge', () => {
    expect(threadPartners('nope', byWeek, keyOf)).toEqual([])
  })

  it('orders partners by week', () => {
    const shuffled = [[marker('a-9', 3)], [marker('a-1', 0)], [marker('a-2', 1)]]
    expect(threadPartners('a-1', shuffled, keyOf).map((m) => m.week)).toEqual([1, 3])
  })
})

describe('threadProgress', () => {
  it('starts at 0 and arrives at 1 after the thread time', () => {
    expect(threadProgress(0, 0)).toBe(0)
    expect(threadProgress(THREAD_MS, 0)).toBe(1)
    expect(threadProgress(THREAD_MS * 3, 0)).toBe(1)
  })

  it('eases out: past halfway in half the time, and never going back', () => {
    expect(threadProgress(THREAD_MS / 2, 0)).toBeGreaterThan(0.5)
    let last = 0
    for (let ms = 0; ms <= THREAD_MS; ms += 25) {
      const p = threadProgress(ms, 0)
      expect(p).toBeGreaterThanOrEqual(last)
      last = p
    }
  })

  it('starts each later thread a stagger after the one before', () => {
    expect(threadProgress(THREAD_STAGGER_MS, 1)).toBe(0)
    expect(threadProgress(THREAD_STAGGER_MS * 2, 1)).toBeGreaterThan(0)
    expect(threadProgress(THREAD_MS + THREAD_STAGGER_MS * 2, 2)).toBe(1)
  })
})

describe('quadPoint', () => {
  const a = { x: 0, y: 100 }
  const c = { x: 50, y: 0 }
  const b = { x: 100, y: 100 }

  it('starts at the first point and ends at the last', () => {
    expect(quadPoint(a, c, b, 0)).toEqual(a)
    expect(quadPoint(a, c, b, 1)).toEqual(b)
  })

  it('bends toward the control point in between', () => {
    expect(quadPoint(a, c, b, 0.5)).toEqual({ x: 50, y: 50 })
  })
})

describe('arcControl', () => {
  it('bows to the upper side of the line between the notes, either way round', () => {
    const left = { x: 100, y: 300 }
    const right = { x: 500, y: 300 }
    expect(arcControl(left, right).y).toBeLessThan(300)
    expect(arcControl(right, left).y).toBeLessThan(300)
  })

  it('bows sideways for notes straight above one another, and returns the middle for the same point', () => {
    const control = arcControl({ x: 200, y: 100 }, { x: 200, y: 500 })
    expect(control.x).not.toBe(200)
    expect(control.y).toBeCloseTo(300)
    expect(arcControl({ x: 5, y: 5 }, { x: 5, y: 5 })).toEqual({ x: 5, y: 5 })
  })
})

describe('endReveal', () => {
  it('keeps the note hidden until the line is nearly there, and has it fully shown on arrival', () => {
    expect(endReveal(0.5)).toBe(0)
    expect(endReveal(0.8)).toBe(0)
    expect(endReveal(0.9)).toBeCloseTo(0.5)
    expect(endReveal(1)).toBe(1)
  })

  it('makes a thread end clickable only once it has appeared', () => {
    expect(THREAD_CLICKABLE_AT).toBeGreaterThanOrEqual(0.9)
    expect(endReveal(THREAD_CLICKABLE_AT)).toBeGreaterThan(0.5)
  })
})
