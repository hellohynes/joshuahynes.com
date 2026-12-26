import { describe, expect, it } from 'vitest'
import type { LayerMarker } from './layers.ts'
import { playlistHeading, playlistTracks } from './playlist.ts'

const marker = (id: string, date: string, week: number, layerId = 'songs'): LayerMarker => ({
  layerId,
  week,
  day: 0,
  item: { id, date, label: id, by: 'x' },
})

const markers = [
  marker('a', '2025-05-02', 0),
  marker('b', '2026-01-10', 36),
  marker('c', '2026-03-02', 45),
  marker('d', '2026-03-02', 45),
  marker('r', '2026-02-02', 40, 'reading'),
  marker('e', '2025-12-31', 35),
]

describe('playlistTracks', () => {
  it('lists the songs added in a year, newest first', () => {
    expect(playlistTracks(markers, '2026').map((m) => m.item.id)).toEqual(['d', 'c', 'b'])
  })

  it('keeps two songs added on one day in the reverse of their order, so the last added is first', () => {
    const ids = playlistTracks(markers, '2026').map((m) => m.item.id)
    expect(ids.indexOf('d')).toBeLessThan(ids.indexOf('c'))
  })

  it('leaves out other layers and other years, and is empty for a year with none', () => {
    expect(playlistTracks(markers, '2025').map((m) => m.item.id)).toEqual(['e', 'a'])
    expect(playlistTracks(markers, '2024')).toEqual([])
  })
})

describe('playlistHeading', () => {
  it('names the year and counts the tracks, singular for one', () => {
    expect(playlistHeading('2026', 3, '2025-04-27')).toEqual({ title: 'Playlist 2026', detail: '3 tracks' })
    expect(playlistHeading('2026', 1, '2025-04-27').detail).toBe('1 track')
  })

  it('says the first year starts where the drawing does, since earlier songs are not shown', () => {
    expect(playlistHeading('2025', 80, '2025-04-27').detail).toBe('80 tracks since Apr 27')
  })
})
