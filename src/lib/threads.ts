// Which markers a selected song is threaded to. Pure: no DOM, React or Vite imports.
import type { LayerMarker } from './layers.ts'

/**
 * The other markers in the same layer that share the song's thread key (the same primary artist for songs), in week
 * order. The song itself and anything in its own week are left out, since a thread inside one ridge goes nowhere.
 * `keyOf` returns a marker's key, or null when it belongs to no thread. Songs outside the ridge weeks have no marker, so
 * they are not partners; they wait for the year lines.
 */
export function threadPartners(
  songId: string,
  markersByWeek: readonly (readonly LayerMarker[])[],
  keyOf: (marker: LayerMarker) => string | null,
): LayerMarker[] {
  const all = markersByWeek.flat()
  const self = all.find((marker) => marker.item.id === songId)
  if (!self) return []
  const key = keyOf(self)
  if (key === null) return []
  return all
    .filter((marker) => marker.layerId === self.layerId && marker.week !== self.week && marker.item.id !== songId && keyOf(marker) === key)
    .sort((a, b) => a.week - b.week)
}

/** How long a thread takes to draw from the selected note to a partner, and how long after one the next one starts. */
export const THREAD_MS = 650
export const THREAD_STAGGER_MS = 80
/** A thread's end can be clicked once its line has (nearly) reached it and the note has appeared. */
export const THREAD_CLICKABLE_AT = 0.95

/** How far along its arc a thread is, 0 to 1, easing out: `elapsedMs` since the song was selected, `index` the thread's place in line. */
export function threadProgress(elapsedMs: number, index: number): number {
  const t = Math.min(1, Math.max(0, (elapsedMs - index * THREAD_STAGGER_MS) / THREAD_MS))
  return 1 - (1 - t) ** 3
}

type Point = { x: number; y: number }

/** The point `t` (0 to 1) along a quadratic curve from `a` through control point `c` to `b`. */
export function quadPoint(a: Point, c: Point, b: Point, t: number): Point {
  const u = 1 - t
  return { x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y }
}

/** The control point of the arc between two notes: off the middle of the line between them, to its upper side. */
export function arcControl(from: Point, to: Point): Point {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const distance = Math.hypot(dx, dy)
  const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }
  if (distance === 0) return mid
  const bow = distance * 0.28 * (dx >= 0 ? 1 : -1)
  return { x: mid.x + (dy / distance) * bow, y: mid.y - (dx / distance) * bow }
}

/** The note at a thread's end appears as the line arrives: 0 until the line is 80% there, 1 when it is there. */
export function endReveal(progress: number): number {
  if (progress >= 1) return 1
  return Math.max(0, (progress - 0.8) / 0.2)
}
