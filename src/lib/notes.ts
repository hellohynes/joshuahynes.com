// Which musical note a song marker is drawn as. Pure: no DOM, React or Vite imports.

export type NoteKind = 'quarter' | 'half' | 'eighth' | 'sixteenth'
export const NOTE_KINDS: readonly NoteKind[] = ['quarter', 'half', 'eighth', 'sixteenth']

/** A song's note: a fixed pick from its id (a hash), so a song looks the same on every visit and the notes are mixed. */
export function noteKind(id: string): NoteKind {
  let hash = 2166136261
  for (let i = 0; i < id.length; i++) hash = Math.imul(hash ^ id.charCodeAt(i), 16777619) >>> 0
  // The low bits of this hash are weak, so mix the high ones in before picking.
  return NOTE_KINDS[(((hash >>> 16) ^ hash) >>> 0) % NOTE_KINDS.length]
}
