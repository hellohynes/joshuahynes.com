import { describe, expect, it } from 'vitest'
import { NOTE_KINDS, noteKind } from './notes.ts'

describe('noteKind', () => {
  it('is always one of the four note shapes', () => {
    for (const id of ['2025-59', '2026-3', 'x', '']) expect(NOTE_KINDS).toContain(noteKind(id))
  })

  it('gives the same song the same shape every time', () => {
    expect(noteKind('2025-59')).toBe(noteKind('2025-59'))
  })

  it('mixes all four shapes, none rare, across songs', () => {
    const counts = new Map<string, number>()
    for (let order = 1; order <= 200; order++) {
      const kind = noteKind(`2026-${order}`)
      counts.set(kind, (counts.get(kind) ?? 0) + 1)
    }
    expect(counts.size).toBe(4)
    for (const n of counts.values()) expect(n).toBeGreaterThanOrEqual(30) // at least 15% each of 200
  })

  it('includes the half and sixteenth notes the markers should vary between', () => {
    expect(NOTE_KINDS).toEqual(expect.arrayContaining(['half', 'sixteenth']))
  })
})
