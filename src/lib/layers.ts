// Dated layers on the weekly ridges (songs first; a reading log or posts later). Pure: no DOM, React or Vite imports,
// and also imported by scripts/build-layers.mjs under Node.
import { weekStart } from './activity.ts'

/**
 * One dated thing on a ridge. Every layer's JSON file is a list of these. `detail` says what the date means ("Added to
 * my 2025 playlist"), `album` and `cover` (a file under public/layers/) are for the card shown over a marker.
 */
export type LayerItem = { id: string; date: string; label: string; by?: string; album?: string; detail?: string; cover?: string }

/** A layer: its items, and how two items belong to the same thread (null for none). */
export type Layer = {
  id: string
  label: string
  items: readonly LayerItem[]
  groupKey?: (item: LayerItem) => string | null
}

/**
 * Where a date lands among the ridges. Tagged, so a later year line (one faint ridge per year before the weekly
 * data) can be a second kind without changing any layer file.
 */
export type Bucket = { kind: 'week'; index: number; day: number }

const DAY_MS = 86_400_000
const DATE = /^\d{4}-\d{2}-\d{2}$/

/** The week index and day (Sunday is 0) of `date` among `weekStarts` (Sundays, oldest first), or null outside them. */
export function bucketOf(date: string, weekStarts: readonly string[]): Bucket | null {
  if (!DATE.test(date)) return null
  const start = weekStart(date)
  const index = weekStarts.indexOf(start)
  if (index === -1) return null
  const day = Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / DAY_MS)
  return { kind: 'week', index, day }
}

/** One layer item that has a ridge: which layer, which week and day. */
export type LayerMarker = { layerId: string; item: LayerItem; week: number; day: number }

/**
 * Every layer's items grouped by week (one list per entry of `weekStarts`, oldest first), each list ordered by day and
 * then by layer order and item order. Items outside the weeks have no marker and are left out.
 */
export function markersByWeek(layers: readonly Layer[], weekStarts: readonly string[]): LayerMarker[][] {
  const byWeek: LayerMarker[][] = weekStarts.map(() => [])
  for (const layer of layers) {
    for (const item of layer.items) {
      const bucket = bucketOf(item.date, weekStarts)
      if (bucket) byWeek[bucket.index].push({ layerId: layer.id, item, week: bucket.index, day: bucket.day })
    }
  }
  // Array.prototype.sort is stable, so equal days keep layer and item order.
  for (const markers of byWeek) markers.sort((a, b) => a.day - b.day)
  return byWeek
}

/** The least distance between two markers on a ridge, centre to centre, in CSS px (a note is about 12 px across). */
export const MARKER_GAP = 12

/**
 * Where each marker of one week sits across the plot, as `u` in 0..1, in the order of `days` (each marker's day of the
 * week, 0..6). A marker is centred on its day; several on one day spread out around that centre and may run past the
 * day's slot. Every pair keeps at least `gap` px (`width` is the plot width), and none passes `end`, the end of the
 * line (the newest week stops at its last recorded day), so markers pushed back from the end keep their spacing.
 */
export function placeMarkers(days: readonly number[], width: number, end: number, gap = MARKER_GAP): number[] {
  const n = days.length
  if (n === 0) return []
  const step = gap / width

  // Spread the markers of each day around that day's centre.
  const perDay = new Map<number, number[]>()
  days.forEach((day, i) => perDay.set(day, [...(perDay.get(day) ?? []), i]))
  const wanted = new Array<number>(n)
  for (const [day, indexes] of perDay) {
    const centre = (day + 0.5) / 7
    indexes.forEach((markerIndex, k) => {
      wanted[markerIndex] = centre + (k - (indexes.length - 1) / 2) * step
    })
  }

  // Left to right: keep the gap and the left edge; then pull back from the line's end; then the left edge again.
  const order = wanted.map((_, i) => i).sort((a, b) => wanted[a] - wanted[b] || a - b)
  const placed = order.map((i) => wanted[i])
  const forward = () => {
    placed[0] = Math.max(placed[0], 0)
    for (let j = 1; j < n; j++) placed[j] = Math.max(placed[j], placed[j - 1] + step)
  }
  forward()
  if (placed[n - 1] > end) {
    placed[n - 1] = end
    for (let j = n - 2; j >= 0; j--) placed[j] = Math.min(placed[j], placed[j + 1] - step)
    forward()
  }

  const result = new Array<number>(n)
  order.forEach((markerIndex, j) => {
    result[markerIndex] = placed[j]
  })
  return result
}

/** The raw song rows we read: only these four fields are used, and nothing else is copied. */
type SongRow = {
  playlistYear: number
  order: number
  name: string
  artist: string
  album: string
  dateAdded: string | null
} & Record<string, unknown>

/**
 * Layer items from song rows: songs with a date on or after `firstWeek` (the first ridge week), oldest first. The item
 * is built by picking id, date, label, by, album and the playlist note (and the cover, when `coverOf` knows one for the
 * album), never by deleting from the row, so no other field, such as a play count, can come along.
 */
export function songItemsFrom(
  rows: readonly SongRow[],
  firstWeek: string,
  coverOf: (album: string, artist: string) => string | undefined = () => undefined,
): LayerItem[] {
  return rows
    .filter((row): row is SongRow & { dateAdded: string } => !!row.dateAdded && row.dateAdded >= firstWeek)
    .map((row) => {
      const cover = coverOf(row.album, row.artist)
      return {
        id: `${row.playlistYear}-${row.order}`,
        date: row.dateAdded,
        label: row.name,
        by: row.artist,
        album: row.album,
        detail: `Added to my ${row.playlistYear} playlist`,
        ...(cover ? { cover } : {}),
      }
    })
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id, 'en', { numeric: true }))
}
