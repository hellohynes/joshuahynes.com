// Keyboard stepping through the weeks and their songs. Pure: no DOM, React or Vite imports.

/** Where keyboard focus is: a week's ridge, and optionally one of that week's songs (an index into its markers). */
export type Focus = { week: number; song: number | null }

/**
 * Up and Down move between weeks (up is older, since older ridges are at the top). The first arrow lands on the newest
 * week. It stops at both ends, and moving to another week drops the song.
 */
export function stepWeek(focus: Focus | null, direction: 'up' | 'down', rows: number): Focus {
  if (!focus) return { week: rows - 1, song: null }
  const week = Math.min(rows - 1, Math.max(0, focus.week + (direction === 'up' ? -1 : 1)))
  return { week, song: null }
}

/** Left and Right move between a week's songs, wrapping; from the ridge itself right goes to the first and left the last. */
export function stepSong(focus: Focus, direction: 'left' | 'right', songs: number): Focus {
  if (songs === 0) return focus
  if (focus.song === null) return { week: focus.week, song: direction === 'right' ? 0 : songs - 1 }
  return { week: focus.week, song: (focus.song + (direction === 'right' ? 1 : songs - 1)) % songs }
}

const ARROWS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'] as const
export type Arrow = (typeof ARROWS)[number]
export const isArrow = (key: string): key is Arrow => (ARROWS as readonly string[]).includes(key)

/**
 * Where an arrow key goes: on from the focused week, or from `resume` (the place kept while a popover was open) when
 * nothing is focused. With neither, any arrow lands on the newest week.
 */
export function stepFocus(args: { focus: Focus | null; resume: Focus | null; key: Arrow; rows: number; songsIn: (week: number) => number }): Focus {
  const { key, rows, songsIn } = args
  const from = args.focus ?? args.resume
  if (!from || key === 'ArrowUp' || key === 'ArrowDown') return stepWeek(from, key === 'ArrowUp' ? 'up' : 'down', rows)
  return stepSong(from, key === 'ArrowLeft' ? 'left' : 'right', songsIn(from.week))
}
