import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { ACTIVITY_WEEKS } from '../src/data/activity.ts'

const script = new URL('./build-layers.mjs', import.meta.url).pathname
const dir = mkdtempSync(join(tmpdir(), 'build-layers-'))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

const first = ACTIVITY_WEEKS[0].start
const dayBefore = new Date(Date.parse(`${first}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10)

const row = (order, dateAdded, over = {}) => ({
  playlistYear: 2026,
  order,
  name: `Song ${order} Secret Title`,
  artist: 'An Artist',
  album: 'An Album',
  dateAdded,
  libraryDateAdded: '2020-01-01',
  estimatedYearPosition: 0.5,
  plays: 123,
  ...over,
})

function run(sourceName, rows, extra = []) {
  const source = join(dir, sourceName)
  const out = join(dir, `${sourceName}.out.json`)
  writeFileSync(source, JSON.stringify(rows))
  const result = spawnSync('node', [script, source, '--out', out, ...extra], { encoding: 'utf8' })
  return { result, out }
}

describe('build-layers', () => {
  it('keeps songs from the first ridge week on, drops null dates, and writes only four fields', () => {
    const { result, out } = run('songs.json', [
      row(1, null),
      row(2, dayBefore),
      row(3, first),
      row(4, first),
    ])
    expect(result.status).toBe(0)
    const items = JSON.parse(readFileSync(out, 'utf8'))
    expect(items.map((i) => i.id)).toEqual(['2026-3', '2026-4'])
    for (const item of items) expect(Object.keys(item).sort()).toEqual(['album', 'by', 'date', 'detail', 'id', 'label'])
    expect(readFileSync(out, 'utf8')).not.toMatch(/plays|123|estimatedYearPosition|libraryDateAdded/i)
  })

  it('prints counts only, never a title or an artist', () => {
    const { result } = run('songs-print.json', [row(1, first)])
    expect(result.stdout).toMatch(/1 song/)
    expect(result.stdout + result.stderr).not.toMatch(/Secret|An Artist/)
  })

  it('refuses an input that is not a .json file, and writes nothing', () => {
    const source = join(dir, 'exports.txt')
    const out = join(dir, 'never.json')
    writeFileSync(source, 'Name\tPlays\n')
    const result = spawnSync('node', [script, source, '--out', out], { encoding: 'utf8' })
    expect(result.status).not.toBe(0)
    expect(existsSync(out)).toBe(false)
  })

  it('fails on JSON that is not a list of rows', () => {
    const source = join(dir, 'object.json')
    writeFileSync(source, '{"songs": []}')
    const result = spawnSync('node', [script, source, '--out', join(dir, 'x.json')], { encoding: 'utf8' })
    expect(result.status).not.toBe(0)
  })
})

describe('the committed songs file', () => {
  const items = JSON.parse(readFileSync(new URL('../src/data/layers/songs.json', import.meta.url), 'utf8'))

  it('has only the known fields on every row, and no play count', () => {
    const allowed = new Set(['id', 'date', 'label', 'by', 'album', 'detail', 'cover'])
    expect(items.length).toBeGreaterThan(0)
    for (const item of items) {
      for (const key of Object.keys(item)) expect(allowed.has(key)).toBe(true)
      for (const key of ['id', 'date', 'label', 'by', 'album', 'detail']) expect(item[key]).toBeTruthy()
    }
    expect(JSON.stringify(items)).not.toMatch(/"[^"]*play[^"]*"\s*:/i)
  })

  it('has unique ids and only dates on or after the first ridge week', () => {
    expect(new Set(items.map((i) => i.id)).size).toBe(items.length)
    for (const item of items) expect(item.date >= first).toBe(true)
  })
})
