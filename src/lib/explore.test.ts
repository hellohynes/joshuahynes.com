import { describe, expect, it } from 'vitest'
import { visibleMarkers } from './explore.ts'

const byWeek = [['w0a', 'w0b'], ['w1a'], [], ['w3a']]

describe('visibleMarkers', () => {
  it('shows nothing at rest', () => {
    expect(visibleMarkers({ hoverWeek: null, openWeek: null, markersByWeek: byWeek })).toEqual([])
  })

  it("shows only the hovered week's markers", () => {
    expect(visibleMarkers({ hoverWeek: 0, openWeek: null, markersByWeek: byWeek })).toEqual(['w0a', 'w0b'])
  })

  it("shows only the open week's markers when nothing is hovered", () => {
    expect(visibleMarkers({ hoverWeek: null, openWeek: 3, markersByWeek: byWeek })).toEqual(['w3a'])
  })

  it("shows the hovered and the open week's markers, once each when they are the same week", () => {
    expect(visibleMarkers({ hoverWeek: 1, openWeek: 3, markersByWeek: byWeek })).toEqual(['w1a', 'w3a'])
    expect(visibleMarkers({ hoverWeek: 1, openWeek: 1, markersByWeek: byWeek })).toEqual(['w1a'])
  })

  it('shows nothing for a week with no songs or one that does not exist', () => {
    expect(visibleMarkers({ hoverWeek: 2, openWeek: null, markersByWeek: byWeek })).toEqual([])
    expect(visibleMarkers({ hoverWeek: 99, openWeek: null, markersByWeek: byWeek })).toEqual([])
  })
})
