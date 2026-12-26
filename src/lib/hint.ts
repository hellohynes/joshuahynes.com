// Remembers that the first-visit hint has been seen. Pure of React and Vite; storage is passed in so a test can
// make it throw. Reading `localStorage` can itself throw (blocked site data, some private windows), so every
// access is guarded and the page works without it.

export const HINT_KEY = 'ridge-hint-seen'

export type HintStorage = Pick<Storage, 'getItem' | 'setItem'>

/** The browser's `localStorage`, or null when it cannot even be reached. */
export function browserStorage(): HintStorage | null {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

export function hintSeen(storage: HintStorage | null = browserStorage()): boolean {
  try {
    return storage?.getItem(HINT_KEY) === '1'
  } catch {
    return false
  }
}

export function markHintSeen(storage: HintStorage | null = browserStorage()): void {
  try {
    storage?.setItem(HINT_KEY, '1')
  } catch {
    // storage unavailable: the hint shows once per load instead of once ever
  }
}
