import { describe, expect, it } from 'vitest'
import { aggregate, parseLogLine, playsLine } from './listening.ts'

const line = (stamp: string, title: string, artist: string, album = 'An Album', seconds = '200') => [stamp, title, artist, album, seconds].join('\t')

describe('parseLogLine', () => {
  it('reads the date, title and artist from a tab-separated line', () => {
    expect(parseLogLine(line('2026-10-30T00:01:58-0400', 'Everything You Want', 'Vertical Horizon'))).toEqual({
      date: '2026-10-30',
      title: 'Everything You Want',
      artist: 'Vertical Horizon',
    })
  })

  it('keeps the date as logged (local time), not shifted by the offset', () => {
    expect(parseLogLine(line('2026-10-31T23:59:59-0400', 'T', 'A'))?.date).toBe('2026-10-31')
  })

  it('skips blank lines, short lines and lines that do not start with a date', () => {
    expect(parseLogLine('')).toBeNull()
    expect(parseLogLine('2026-10-30T00:00:00-0400\tonly two')).toBeNull()
    expect(parseLogLine(line('not a date', 'T', 'A'))).toBeNull()
  })
})

describe('aggregate', () => {
  const songs = [
    { id: 'a', label: 'Denali', by: 'Portugal. The Man' },
    { id: 'b', label: 'Sixteen', by: 'Rainbow Kitten Surprise' },
    { id: 'c', label: 'Never Played', by: 'Nobody' },
  ]
  const rows = [
    { date: '2026-05-02', title: 'Denali', artist: 'Portugal. The Man' },
    { date: '2026-04-28', title: 'denali', artist: 'PORTUGAL. THE MAN' },
    { date: '2026-05-02', title: 'Some Other Song', artist: 'Someone' },
    { date: '2026-06-10', title: 'Denali (Live)', artist: 'Portugal. The Man feat. A Guest' },
    { date: '2026-05-02', title: 'Sixteen', artist: 'Another Band' },
  ]

  it('counts plays per day, every track, matched or not', () => {
    expect(aggregate(rows, songs).days).toEqual({ '2026-04-28': 1, '2026-05-02': 3, '2026-06-10': 1 })
  })

  it('matches a song on its title and primary artist, whatever the case, brackets or guests', () => {
    const { songs: heard } = aggregate(rows, songs)
    expect(heard.a.plays).toBe(3)
  })

  it('takes the earliest and latest date whatever order the log was read in', () => {
    const { songs: heard } = aggregate(rows, songs)
    expect(heard.a).toEqual({ first: '2026-04-28', last: '2026-06-10', plays: 3 })
  })

  it('leaves out a song never played, and does not match the same title by another artist', () => {
    const { songs: heard } = aggregate(rows, songs)
    expect(heard.b).toBeUndefined()
    expect(heard.c).toBeUndefined()
  })

  it('keeps only dates, counts and the ids of songs already on the site', () => {
    expect(JSON.stringify(aggregate(rows, songs))).not.toMatch(/Someone|Some Other Song|Another Band/)
  })
})

describe('playsLine', () => {
  it('gives the total plays, singular for one', () => {
    expect(playsLine({ first: '2026-04-22', last: '2026-11-03', plays: 96 }, '2026-04-20')).toBe('96 plays')
    expect(playsLine({ first: '2026-05-02', last: '2026-05-02', plays: 1 }, '2026-04-20')).toBe('1 play')
  })

  it('puts thousands apart', () => {
    expect(playsLine({ first: '2026-04-22', last: '2026-11-03', plays: 1234 }, '2026-04-20')).toBe('1,234 plays')
  })

  it('says nothing was logged since the log began for a song with no plays, rather than claiming it was never played', () => {
    expect(playsLine(undefined, '2026-04-20')).toBe('No plays logged since Apr 20')
  })
})
