// Matching an album to catalogue search results, and naming its cover file. Pure: no DOM, React or Vite imports, and
// also imported by scripts/fetch-covers.mjs and scripts/build-layers.mjs under Node.
import { primaryArtist } from './artist.ts'

/** Lower-case words only: accents and punctuation gone, "&" as "and", and edition, release-type and bracketed extras dropped. */
export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[([][^)\]]*[)\]]/g, ' ')
    .replace(/\s+[-–—]\s+(single|ep)\s*$/, ' ')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

/** One album by one primary artist, the same however it is spelled across songs: the key a cover is stored under. */
export const coverKey = (album: string, artist: string): string => `${normalize(album)}|${normalize(primaryArtist(artist))}`

/** A stable short file name for a cover key (FNV-1a over the key, twice for twelve hex digits). */
export function coverFile(key: string): string {
  const hash = (seed: number) => {
    let h = seed
    for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619) >>> 0
    return h.toString(16).padStart(8, '0')
  }
  return `${hash(2166136261)}${hash(2166136261 ^ 0x9e3779b9).slice(0, 4)}.jpg`
}

export type CatalogResult = { collectionName: string; artistName: string; artworkUrl100: string }

/**
 * The search result for this album by this artist, or null. The album must match once edition and release-type words
 * are stripped, and the artist must match on the first name of the credit (so a guest on either side is fine).
 */
export function pickMatch(results: readonly CatalogResult[], album: string, artist: string): CatalogResult | null {
  const wantedAlbum = normalize(album)
  const wantedArtist = normalize(primaryArtist(artist))
  return (
    results.find((result) => {
      if (normalize(result.collectionName) !== wantedAlbum) return false
      const found = normalize(result.artistName)
      return found.includes(wantedArtist) || wantedArtist.includes(found)
    }) ?? null
  )
}

/** The catalogue's artwork URL at another size (it serves any square size by name). */
export const artworkUrl = (url100: string, size: number): string => url100.replace(/\/\d+x\d+bb\.jpg$/, `/${size}x${size}bb.jpg`)

export type SongResult = { trackName: string; artistName: string; collectionName: string; artworkUrl100: string }

/**
 * The song search result for this track by this artist, for an album the album search could not match (a single, or an
 * album named differently): the track name must match and the artist must match on the first name of the credit. Its
 * artwork is the cover of whichever release the catalogue lists the track on.
 */
export function pickSongMatch(results: readonly SongResult[], label: string, artist: string): SongResult | null {
  const wantedTrack = normalize(label)
  const wantedArtist = normalize(primaryArtist(artist))
  return (
    results.find((result) => {
      if (normalize(result.trackName) !== wantedTrack) return false
      const found = normalize(result.artistName)
      return found.includes(wantedArtist) || wantedArtist.includes(found)
    }) ?? null
  )
}
