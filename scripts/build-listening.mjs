// Builds src/data/listening.json from the per-day listening logs. Run it with `pnpm listening [notes-root]`; the root
// defaults to ~/notes/sessions and holds <date>/music.log files (tab-separated: timestamp, title, artist, album, seconds).
// The output is aggregate: the first and last date logged, and for each song already on the site its first date, last date
// and plays. No title, artist, album or hour of day is written. Only counts are printed.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import songs from '../src/data/layers/songs.json' with { type: 'json' }
import { aggregate, parseLogLine } from '../src/lib/listening.ts'

const args = process.argv.slice(2)
const outAt = args.indexOf('--out')
const outPath = outAt === -1 ? new URL('../src/data/listening.json', import.meta.url) : args[outAt + 1]
const root = args.find((arg, i) => !arg.startsWith('--') && (outAt === -1 || i !== outAt + 1)) ?? join(homedir(), 'notes', 'sessions')

if (!existsSync(root)) {
  console.error('build-listening failed (root)')
  process.exit(1)
}

const rows = []
let files = 0
for (const name of readdirSync(root).sort()) {
  const log = join(root, name, 'music.log')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(name) || !existsSync(log)) continue
  files++
  for (const line of readFileSync(log, 'utf8').split('\n')) {
    const row = parseLogLine(line)
    if (row) rows.push(row)
  }
}
if (rows.length === 0) {
  console.error('build-listening failed (empty)')
  process.exit(1)
}

const { days, songs: heard } = aggregate(rows, songs)
const dates = Object.keys(days).sort()
const ids = Object.keys(heard).sort()
const out = {
  since: dates[0],
  until: dates[dates.length - 1],
  songs: Object.fromEntries(ids.map((id) => [id, heard[id]])),
}
const body = [
  '{',
  `  "since": ${JSON.stringify(out.since)},`,
  `  "until": ${JSON.stringify(out.until)},`,
  '  "songs": {',
  ids.map((id) => `    ${JSON.stringify(id)}: ${JSON.stringify(heard[id])}`).join(',\n'),
  '  }',
  '}',
].join('\n')
writeFileSync(outPath, `${body}\n`)
console.log(`read ${rows.length} plays from ${files} days; ${dates.length} days logged, wrote ${ids.length} of ${songs.length} songs`)
