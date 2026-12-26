import { describe, expect, it } from 'vitest'
import { stepFocus, stepSong, stepWeek } from './weeknav.ts'

describe('stepWeek', () => {
  it('lands on the newest week with the first arrow, whichever way it points', () => {
    expect(stepWeek(null, 'up', 80)).toEqual({ week: 79, song: null })
    expect(stepWeek(null, 'down', 80)).toEqual({ week: 79, song: null })
  })

  it('moves up to older weeks and down to newer ones', () => {
    expect(stepWeek({ week: 40, song: null }, 'up', 80).week).toBe(39)
    expect(stepWeek({ week: 40, song: null }, 'down', 80).week).toBe(41)
  })

  it('stops at both ends instead of wrapping', () => {
    expect(stepWeek({ week: 0, song: null }, 'up', 80).week).toBe(0)
    expect(stepWeek({ week: 79, song: null }, 'down', 80).week).toBe(79)
  })

  it('drops the song when the week changes', () => {
    expect(stepWeek({ week: 40, song: 2 }, 'up', 80)).toEqual({ week: 39, song: null })
  })
})

describe('stepSong', () => {
  it('goes to the first song going right and the last going left, from the ridge itself', () => {
    expect(stepSong({ week: 5, song: null }, 'right', 4)).toEqual({ week: 5, song: 0 })
    expect(stepSong({ week: 5, song: null }, 'left', 4)).toEqual({ week: 5, song: 3 })
  })

  it('moves between songs and wraps within the week', () => {
    expect(stepSong({ week: 5, song: 1 }, 'right', 4).song).toBe(2)
    expect(stepSong({ week: 5, song: 3 }, 'right', 4).song).toBe(0)
    expect(stepSong({ week: 5, song: 0 }, 'left', 4).song).toBe(3)
  })

  it('keeps the ridge when the week has no songs', () => {
    expect(stepSong({ week: 5, song: null }, 'right', 0)).toEqual({ week: 5, song: null })
  })
})

describe('stepFocus', () => {
  const base = { rows: 80, songsIn: () => 3 }

  it('continues from the week a popover was opened on', () => {
    const resume = { week: 40, song: null }
    expect(stepFocus({ ...base, focus: null, resume, key: 'ArrowUp' }).week).toBe(39)
    expect(stepFocus({ ...base, focus: null, resume, key: 'ArrowDown' }).week).toBe(41)
    expect(stepFocus({ ...base, focus: null, resume: { week: 40, song: 1 }, key: 'ArrowRight' })).toEqual({ week: 40, song: 2 })
  })

  it('goes on from the focused week rather than the kept one', () => {
    expect(stepFocus({ ...base, focus: { week: 10, song: null }, resume: { week: 40, song: null }, key: 'ArrowUp' }).week).toBe(9)
  })

  it('lands on the newest week with any arrow when there is neither', () => {
    for (const key of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'] as const) {
      expect(stepFocus({ ...base, focus: null, resume: null, key })).toEqual({ week: 79, song: null })
    }
  })
})
