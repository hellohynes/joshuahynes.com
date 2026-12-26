// The yearly playlist panel's contents. Pure: no DOM, React or Vite imports.
import { count, monthDay } from './format.ts'
import type { LayerMarker } from './layers.ts'

/** The songs added in `year`, newest first (of two on one day, the later in the layer first). Other layers are left out. */
export function playlistTracks(markers: readonly LayerMarker[], year: string): LayerMarker[] {
  return markers
    .filter((marker) => marker.layerId === 'songs' && marker.item.date.startsWith(year))
    .map((marker, order) => ({ marker, order }))
    .sort((a, b) => (a.marker.item.date === b.marker.item.date ? b.order - a.order : a.marker.item.date < b.marker.item.date ? 1 : -1))
    .map(({ marker }) => marker)
}

/**
 * The panel's title and its line under it. Songs are only kept from the first week of the drawing, so the year that
 * contains it counts "since" that day rather than claiming the whole playlist.
 */
export function playlistHeading(year: string, tracks: number, firstWeekStart: string): { title: string; detail: string } {
  const since = firstWeekStart.startsWith(year) ? ` since ${monthDay(firstWeekStart)}` : ''
  return { title: `Playlist ${year}`, detail: `${count(tracks, 'track')}${since}` }
}
