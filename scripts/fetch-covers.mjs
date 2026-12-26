// Fetches album covers for the songs on the ridges. Run it with `pnpm covers`, then `pnpm layers <playlist-songs.json>`
// to put the cover file names on the songs. Each distinct album is looked up once in Apple's public iTunes Search API
// (no key; it allows about 20 requests a minute), matched on album and artist, and its artwork is saved as a small
// local JPEG under public/layers/songs/, so the site itself never calls Apple. Matches are kept in
// src/data/layers/covers.json (null for "tried, no match", so a re-run only looks up what is new).
// `--retry-misses` looks up the nulls again; `--review <file>` writes what each album matched to, for checking.
// Only counts are printed.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { artworkUrl, coverFile, coverKey, pickMatch, pickSongMatch } from '../src/lib/covers.ts'

const SIZE = 128 // shown at 64 px, so twice that for sharp screens
const DELAY_MS = 3200
const songsUrl = new URL('../src/data/layers/songs.json', import.meta.url)
const manifestUrl = new URL('../src/data/layers/covers.json', import.meta.url)
const outDir = new URL('../public/layers/songs/', import.meta.url)

const args = process.argv.slice(2)
const retryMisses = args.includes('--retry-misses')
const reviewAt = args.indexOf('--review')
const reviewPath = reviewAt === -1 ? null : args[reviewAt + 1]

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const manifest = existsSync(manifestUrl) ? JSON.parse(readFileSync(manifestUrl, 'utf8')) : {}
const save = () => {
  const sorted = Object.fromEntries(Object.entries(manifest).sort(([a], [b]) => a.localeCompare(b)))
  writeFileSync(manifestUrl, `${JSON.stringify(sorted, null, 1)}\n`)
}

async function get(url) {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(url, { signal: AbortSignal.timeout(15000) })
    if ((response.status === 403 || response.status === 429) && attempt < 3) {
      await sleep(60_000)
      continue
    }
    if (!response.ok) throw new Error(`http ${response.status}`)
    return response
  }
}

const songs = JSON.parse(readFileSync(songsUrl, 'utf8'))
const wanted = new Map()
for (const song of songs) {
  if (!song.album || !song.by) continue
  const key = coverKey(song.album, song.by)
  // Keep every song of the album, for the track-name fallback below.
  if (!wanted.has(key)) wanted.set(key, { album: song.album, artist: song.by, labels: [] })
  wanted.get(key).labels.push(song.label)
}

mkdirSync(outDir, { recursive: true })
const review = []
let found = 0
let missed = 0
let failed = 0
let looked = 0

for (const [key, { album, artist, labels }] of wanted) {
  if (key in manifest && (manifest[key] !== null || !retryMisses)) {
    if (manifest[key]) found++
    else missed++
    continue
  }
  try {
    if (looked++) await sleep(DELAY_MS)
    // First the album, in the album search; when that finds nothing (a single, or an album named differently), the
    // songs on it, in the song search, taking the artwork of the release the catalogue lists the track on.
    const search = async (term, entity) => (await (await get(`https://itunes.apple.com/search?${new URLSearchParams({ term, entity, limit: '8' })}`)).json()).results ?? []
    const firstArtist = artist.split(/\s+&\s+|,\s*/)[0]
    let match = key in manifest ? null : pickMatch(await search(`${album} ${firstArtist}`, 'album'), album, artist)
    let how = 'album'
    for (const label of match ? [] : labels) {
      await sleep(DELAY_MS)
      const found = pickSongMatch(await search(`${label} ${firstArtist}`, 'song'), label, artist)
      if (found) {
        match = found
        how = 'song'
        break
      }
    }
    if (match) {
      const file = coverFile(key)
      writeFileSync(new URL(file, outDir), Buffer.from(await (await get(artworkUrl(match.artworkUrl100, SIZE))).arrayBuffer()))
      manifest[key] = file
      found++
      review.push(`ok   | ${album} | ${artist} -> ${match.collectionName} | ${match.artistName} (${how})`)
    } else {
      manifest[key] = null
      missed++
      review.push(`none | ${album} | ${artist}`)
    }
  } catch {
    failed++ // a network or API failure is not "no match": leave it out of the manifest so a re-run tries again
  }
  if (looked % 10 === 0) save()
}
save()
if (reviewPath) writeFileSync(reviewPath, `${review.join('\n')}\n`)
console.log(`covers: ${found} found, ${missed} without a match, ${failed} failed, of ${wanted.size} albums`)
