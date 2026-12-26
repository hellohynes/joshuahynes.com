// Builds src/data/layers/songs.json from a playlist export. Run it with `pnpm layers <playlist-songs.json>` (after
// `pnpm activity`, since the first ridge week sets which songs have a ridge).
// Only the song title, the artist and the date added are used: the output has exactly id, date, label and by.
// The input must be a .json file; the iTunes .txt exports (they carry play counts) are refused and never read.
// Only counts are printed, never a title or an artist.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { ACTIVITY_WEEKS } from '../src/data/activity.ts'
import { coverKey } from '../src/lib/covers.ts'
import { songItemsFrom } from '../src/lib/layers.ts'

const fail = (tag) => {
  console.error(`build-layers failed (${tag})`)
  process.exit(1)
}

const args = process.argv.slice(2)
const outAt = args.indexOf('--out')
const outPath = outAt === -1 ? new URL('../src/data/layers/songs.json', import.meta.url) : args[outAt + 1]
const source = args.find((arg, i) => !arg.startsWith('--') && (outAt === -1 || i !== outAt + 1))

if (!source || !source.toLowerCase().endsWith('.json')) fail('input')

let rows
try {
  rows = JSON.parse(readFileSync(source, 'utf8'))
} catch {
  fail('read')
}
if (!Array.isArray(rows)) fail('shape')

// Covers found by `pnpm covers` (album key to file name, null when none matched), kept apart so a rebuild keeps them.
const manifestUrl = new URL('../src/data/layers/covers.json', import.meta.url)
const covers = existsSync(manifestUrl) ? JSON.parse(readFileSync(manifestUrl, 'utf8')) : {}

const firstWeek = ACTIVITY_WEEKS[0].start
const items = songItemsFrom(rows, firstWeek, (album, artist) => covers[coverKey(album, artist)] ?? undefined)
writeFileSync(outPath, `[\n${items.map((item) => `  ${JSON.stringify(item)}`).join(',\n')}\n]\n`)
console.log(`wrote ${items.length} songs dated ${firstWeek} or later`)
