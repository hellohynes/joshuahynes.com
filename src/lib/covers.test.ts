import { describe, expect, it } from 'vitest'
import { artworkUrl, coverFile, coverKey, normalize, pickMatch, pickSongMatch } from './covers.ts'

describe('normalize', () => {
  it('lower-cases, drops accents and punctuation, and treats & as and', () => {
    expect(normalize('Beyoncé & Jay-Z!')).toBe('beyonce and jay z')
  })

  it('drops edition and release-type suffixes and bracketed extras', () => {
    expect(normalize('NEVER ENOUGH (PORCHES VERSION) - Single')).toBe('never enough')
    expect(normalize('El Pintor (Bonus Tracks) - EP')).toBe('el pintor')
    expect(normalize('Floral Green [Deluxe Edition]')).toBe('floral green')
  })
})

describe('coverKey', () => {
  it('is the same for the same album and primary artist whatever the guests or the case', () => {
    expect(coverKey('Floral Green', 'Title Fight')).toBe(coverKey('FLORAL GREEN - EP', 'title fight'))
    expect(coverKey('NEVER ENOUGH', 'Turnstile & Porches')).toBe(coverKey('Never Enough', 'Turnstile'))
  })

  it('differs between albums', () => {
    expect(coverKey('Floral Green', 'Title Fight')).not.toBe(coverKey('Shed', 'Title Fight'))
  })
})

describe('coverFile', () => {
  it('is a stable short .jpg name for a key', () => {
    const key = coverKey('Floral Green', 'Title Fight')
    expect(coverFile(key)).toBe(coverFile(key))
    expect(coverFile(key)).toMatch(/^[0-9a-f]{12}\.jpg$/)
    expect(coverFile(key)).not.toBe(coverFile(coverKey('Shed', 'Title Fight')))
  })
})

describe('pickMatch', () => {
  const result = (collectionName: string, artistName: string) => ({ collectionName, artistName, artworkUrl100: `https://x/${collectionName}/100x100bb.jpg` })

  it('takes the result with the same album and the same artist', () => {
    const results = [result('Other Album', 'Title Fight'), result('Floral Green', 'Title Fight')]
    expect(pickMatch(results, 'Floral Green', 'Title Fight')?.collectionName).toBe('Floral Green')
  })

  it('matches a single or deluxe edition of the album, and a credit with guests', () => {
    expect(pickMatch([result('NEVER ENOUGH (PORCHES VERSION) - Single', 'Turnstile & Porches')], 'NEVER ENOUGH', 'Turnstile')).not.toBeNull()
  })

  it('rejects the right album by the wrong artist', () => {
    expect(pickMatch([result('Floral Green', 'Some Cover Band')], 'Floral Green', 'Title Fight')).toBeNull()
  })

  it('rejects the right artist with a different album', () => {
    expect(pickMatch([result('Shed', 'Title Fight')], 'Floral Green', 'Title Fight')).toBeNull()
  })

  it('is null for no results', () => {
    expect(pickMatch([], 'Floral Green', 'Title Fight')).toBeNull()
  })

  it('matches the artist on the first name of a collaboration credit', () => {
    expect(pickMatch([result('Album', 'Post Malone')], 'Album', 'Post Malone & Swae Lee')).not.toBeNull()
  })
})

describe('artworkUrl', () => {
  it('asks for the size wanted', () => {
    expect(artworkUrl('https://is1-ssl.mzstatic.com/image/thumb/a/b/100x100bb.jpg', 128)).toBe('https://is1-ssl.mzstatic.com/image/thumb/a/b/128x128bb.jpg')
  })
})

describe('pickSongMatch', () => {
  const song = (trackName: string, artistName: string) => ({ trackName, artistName, collectionName: 'Some Release', artworkUrl100: 'https://x/100x100bb.jpg' })

  it('takes the result with the same track name by the same artist', () => {
    const results = [song('Other Song', 'Portugal. The Man'), song('Denali', 'Portugal. The Man')]
    expect(pickSongMatch(results, 'Denali', 'Portugal. The Man')?.trackName).toBe('Denali')
  })

  it('ignores a featured-artist tag in the title', () => {
    expect(pickSongMatch([song('Summer of Luv', 'Portugal. The Man')], 'Summer of Luv (feat. Unknown Mortal Orchestra)', 'Portugal. The Man')).not.toBeNull()
  })

  it('rejects the same track name by a different artist', () => {
    expect(pickSongMatch([song('Denali', 'Someone Else')], 'Denali', 'Portugal. The Man')).toBeNull()
  })

  it('is null for no results', () => {
    expect(pickSongMatch([], 'Denali', 'Portugal. The Man')).toBeNull()
  })
})
