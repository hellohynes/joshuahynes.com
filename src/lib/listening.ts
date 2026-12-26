// What the listening log says, boiled down to what the site may keep. Pure: no DOM, React or Vite imports, and also
// imported by scripts/build-listening.mjs under Node. The log's lines are tab-separated: a timestamp, title, artist, album
// and seconds. Only the date, and the title and artist for matching, are read. All that is stored is the date the log
// begins and how many times each song already on the site was played.
import { primaryArtist } from './artist.ts'
import { normalize } from './covers.ts'
import { count, monthDay } from './format.ts'

export type PlayRow = { date: string; title: string; artist: string }

/** One log line as a play, or null for a blank or malformed line. The date is the one logged (local time). */
export function parseLogLine(line: string): PlayRow | null {
  const [stamp, title, artist, , seconds] = line.split('\t')
  if (!stamp || !title || artist === undefined || seconds === undefined || !/^\d{4}-\d{2}-\d{2}T/.test(stamp)) return null
  return { date: stamp.slice(0, 10), title, artist }
}

const songKey = (title: string, artist: string) => `${normalize(title)}|${normalize(primaryArtist(artist))}`

/**
 * Plays per day, and plays per song on the site. A song is matched on its title and primary artist, ignoring case,
 * brackets and guests. A song never played is left out.
 */
export function aggregate(
  rows: readonly PlayRow[],
  songs: readonly { id: string; label: string; by?: string }[],
): { days: Record<string, number>; songs: Record<string, number> } {
  const ids = new Map(songs.map((song) => [songKey(song.label, song.by ?? ''), song.id]))
  const days: Record<string, number> = {}
  const plays: Record<string, number> = {}
  for (const row of rows) {
    days[row.date] = (days[row.date] ?? 0) + 1
    const id = ids.get(songKey(row.title, row.artist))
    if (id) plays[id] = (plays[id] ?? 0) + 1
  }
  return { days, songs: plays }
}

/** A song's total plays in the log ("96 plays"), or that none were logged since the log began (`since`, a date). */
export function playsLine(plays: number | undefined, since: string): string {
  if (!plays) return `No plays logged since ${monthDay(since)}`
  return count(plays, 'play')
}
