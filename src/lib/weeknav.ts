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
