// The primary artist of a credit, for grouping songs by artist. Pure; the keep-whole list is data.
// The import attribute is for Node, which the build scripts run under; Vite and TypeScript accept it too.
import artists from '../data/layers/artists.json' with { type: 'json' }

// A credit splits on " & ", "feat." and ", ": the first part is the primary artist. Band names that contain those
// separators (Mumford & Sons, Earth, Wind & Fire) are listed in artists.json and kept whole.
const SEPARATOR = /\s+&\s+|\s+feat\.?\s+|,\s*/i
const NEXT_SEPARATOR = /^(\s+&\s+|\s+feat\.?\s+|,\s*)/i

const KEEP_WHOLE: readonly string[] = [...artists.keepWhole].sort((a, b) => b.length - a.length)

export function primaryArtist(name: string, keepWhole: readonly string[] = KEEP_WHOLE): string {
  const credit = name.trim()
  const lower = credit.toLowerCase()
  for (const band of keepWhole) {
    const bandLower = band.toLowerCase()
    if (lower === bandLower) return credit
    // A listed band followed by a separator and a guest ("Drew Holcomb & The Neighbors & The National Parks").
    if (lower.startsWith(bandLower) && NEXT_SEPARATOR.test(credit.slice(band.length))) return credit.slice(0, band.length)
  }
  return credit.split(SEPARATOR)[0].trim()
}

/** The grouping key for an artist credit: the primary artist, lower-cased. */
export const artistKey = (name: string): string => primaryArtist(name).toLowerCase()
