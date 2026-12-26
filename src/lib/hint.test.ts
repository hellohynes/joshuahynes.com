import { describe, expect, it } from 'vitest'
import { HINT_KEY, hintSeen, markHintSeen } from './hint.ts'

const memory = () => {
  const data = new Map<string, string>()
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  }
}

const throwing = {
  getItem: () => {
    throw new Error('blocked')
  },
  setItem: () => {
    throw new Error('blocked')
  },
}

describe('hint memory', () => {
  it('is not seen until it is marked, then stays seen', () => {
    const storage = memory()
    expect(hintSeen(storage)).toBe(false)
    markHintSeen(storage)
    expect(storage.getItem(HINT_KEY)).toBe('1')
    expect(hintSeen(storage)).toBe(true)
  })

  it('treats a storage that throws as not seen, and marking it does not throw', () => {
    expect(hintSeen(throwing)).toBe(false)
    expect(() => markHintSeen(throwing)).not.toThrow()
  })

  it('treats missing storage as not seen', () => {
    expect(hintSeen(null)).toBe(false)
    expect(() => markHintSeen(null)).not.toThrow()
  })
})
