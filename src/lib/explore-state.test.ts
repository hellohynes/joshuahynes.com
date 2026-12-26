import { describe, expect, it } from 'vitest'
import { exploreReducer, REST, scrolledAway, shouldHandleEsc, shouldOpen } from './explore.ts'

describe('exploreReducer', () => {
  it('opens a week, and a song within a week', () => {
    expect(exploreReducer(REST, { type: 'openWeek', week: 12 })).toEqual({ week: 12, song: null })
    expect(exploreReducer(REST, { type: 'openSong', week: 12, song: 'a' })).toEqual({ week: 12, song: 'a' })
  })

  it('opening another week replaces the open one and clears the song', () => {
    const open = { week: 12, song: 'a' }
    expect(exploreReducer(open, { type: 'openWeek', week: 30 })).toEqual({ week: 30, song: null })
  })

  it('steps back one level at a time: song, then week, then nothing', () => {
    const song = { week: 12, song: 'a' }
    const week = exploreReducer(song, { type: 'back' })
    expect(week).toEqual({ week: 12, song: null })
    expect(exploreReducer(week, { type: 'back' })).toEqual(REST)
  })

  it('does nothing when stepping back from rest (the same state, so nothing re-renders)', () => {
    expect(exploreReducer(REST, { type: 'back' })).toBe(REST)
  })

  it('closes everything at once', () => {
    expect(exploreReducer({ week: 3, song: 'a' }, { type: 'close' })).toEqual(REST)
  })
})

describe('shouldOpen', () => {
  const ok = { onInteractive: false, selectionCollapsed: true, detail: 1, drawnIn: true }

  it('opens on a plain click on the drawing', () => {
    expect(shouldOpen(ok)).toBe(true)
  })

  it('does not open from a click on a link, button or input', () => {
    expect(shouldOpen({ ...ok, onInteractive: true })).toBe(false)
  })

  it('does not open when the click ends a text selection', () => {
    expect(shouldOpen({ ...ok, selectionCollapsed: false })).toBe(false)
  })

  it('does not open from the second click of a double-click', () => {
    expect(shouldOpen({ ...ok, detail: 2 })).toBe(false)
  })

  it('does not open until the drawing has finished drawing in', () => {
    expect(shouldOpen({ ...ok, drawnIn: false })).toBe(false)
  })
})

describe('shouldHandleEsc', () => {
  const ok = { key: 'Escape', isComposing: false, defaultPrevented: false, level: 1 }

  it('handles Escape when something is open', () => {
    expect(shouldHandleEsc(ok)).toBe(true)
  })

  it('ignores other keys, an IME composition, a key already handled, and Escape at rest', () => {
    expect(shouldHandleEsc({ ...ok, key: 'Enter' })).toBe(false)
    expect(shouldHandleEsc({ ...ok, isComposing: true })).toBe(false)
    expect(shouldHandleEsc({ ...ok, defaultPrevented: true })).toBe(false)
    expect(shouldHandleEsc({ ...ok, level: 0 })).toBe(false)
  })
})

describe('scrolledAway', () => {
  it('ignores the scroll event of a scroll the drawing made, which ends where it was recorded', () => {
    expect(scrolledAway(420, 420)).toBe(false)
    expect(scrolledAway(420, 420.4)).toBe(false)
  })

  it('sees someone scrolling either way', () => {
    expect(scrolledAway(420, 421)).toBe(true)
    expect(scrolledAway(420, 300)).toBe(true)
  })
})
