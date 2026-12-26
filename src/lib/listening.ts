// What the listening log says, boiled down to what the site may keep. Pure: no DOM, React or Vite imports, and also
// imported by scripts/build-listening.mjs under Node. The log's lines are tab-separated: a timestamp, title, artist, album
// and seconds. Only the date, and the title and artist for matching, are read; none of them is stored, only first, last
// and plays for a song already on the site.
import { primaryArtist } from './artist.ts'
import { normalize } from './covers.ts'
import { count, monthDay } from './format.ts'

export type PlayRow = { date: string; title: string; artist: string }
export type Heard = { first: string; last: string; plays: number }

/** One log line as a play, or null for a blank or malformed line. The date is the one logged (local time). */
export function parseLogLine(line: string): PlayRow | null {
  const [stamp, title, artist, , seconds] = line.split('\t')
  if (!stamp || !title || artist === undefined || seconds === undefined || !/^\d{4}-\d{2}-\d{2}T/.test(stamp)) return null
  return { date: stamp.slice(0, 10), title, artist }
}

const songKey = (title: string, artist: string) => `${normalize(title)}|${normalize(primaryArtist(artist))}`

/**
 * Plays per day, and for each song on the site the first and last day it was played and how many times. A song is
 * matched on its title and primary artist, ignoring case, brackets and guests. A song never played is left out.
 */
export function aggregate(
  rows: readonly PlayRow[],
  songs: readonly { id: string; label: string; by?: string }[],
): { days: Record<string, number>; songs: Record<string, Heard> } {
  const ids = new Map(songs.map((song) => [songKey(song.label, song.by ?? ''), song.id]))
  const days: Record<string, number> = {}
  const heard: Record<string, Heard> = {}
  for (const row of rows) {
    days[row.date] = (days[row.date] ?? 0) + 1
    const id = ids.get(songKey(row.title, row.artist))
    if (!id) continue
    const so = heard[id]
    heard[id] = so
      ? { first: row.date < so.first ? row.date : so.first, last: row.date > so.last ? row.date : so.last, plays: so.plays + 1 }
      : { first: row.date, last: row.date, plays: 1 }
  }
  return { days, songs: heard }
}

/** A song's total plays in the log ("96 plays"), or that none were logged since the log began (`since`, a date). */
export function playsLine(heard: Heard | undefined, since: string): string {
  if (!heard) return `No plays logged since ${monthDay(since)}`
  return count(heard.plays, 'play')
}
