import { describe, expect, it } from 'vitest'
import { pushView, settle } from './layerStack.ts'

describe('pushView', () => {
  it('adds the first view as a layer that is not leaving', () => {
    expect(pushView([], 'card')).toEqual([{ key: 1, view: 'card', leaving: false }])
  })

  it('marks the layers already there as leaving and adds the new one after them', () => {
    const layers = pushView(pushView([], 'card'), 'song')
    expect(layers).toEqual([
      { key: 1, view: 'card', leaving: true },
      { key: 2, view: 'song', leaving: false },
    ])
  })

  it('marks everything as leaving when nothing should show', () => {
    const layers = pushView(pushView([], 'song'), null)
    expect(layers).toEqual([{ key: 1, view: 'song', leaving: true }])
  })

  it('gives every layer a key that no other layer holds', () => {
    let layers = pushView([], 'a')
    layers = pushView(layers, 'b')
    layers = pushView(layers, 'c')
    expect(new Set(layers.map((l) => l.key)).size).toBe(layers.length)
  })

  it('keeps at most two leaving layers, dropping the oldest, so a quick sweep does not pile layers up', () => {
    let layers = pushView([], 'a')
    layers = pushView(layers, 'b')
    layers = pushView(layers, 'c')
    layers = pushView(layers, 'd')
    expect(layers.map((l) => [l.view, l.leaving])).toEqual([['b', true], ['c', true], ['d', false]])
  })

  it('keeps a view that was leaving a frame ago, so one view can follow another out', () => {
    let layers = pushView([], 'week')
    layers = pushView(layers, null) // the week starts to leave
    layers = pushView(layers, 'card') // and a card arrives a frame later
    expect(layers.map((l) => [l.view, l.leaving])).toEqual([['week', true], ['card', false]])
  })

  it('keeps counting up after earlier layers have settled away', () => {
    let layers = pushView([], 'a')
    layers = settle(pushView(layers, 'b'))
    layers = pushView(layers, 'c')
    expect(layers.map((l) => l.view)).toEqual(['b', 'c'])
    expect(layers[1].key).toBeGreaterThan(layers[0].key)
  })
})

describe('settle', () => {
  it('drops the layers that have finished leaving and keeps the current one', () => {
    const layers = pushView(pushView([], 'card'), 'song')
    expect(settle(layers)).toEqual([{ key: 2, view: 'song', leaving: false }])
  })

  it('leaves nothing behind once everything has left', () => {
    expect(settle(pushView(pushView([], 'song'), null))).toEqual([])
  })
})
