import { describe, expect, it } from 'vitest'
import { INSET_BOTTOM, INSET_TOP, plotGeometry, ridgePoint, scrollRange, scrollScreens, thumbPoint, upToShow, weekOnScreen } from './plot.ts'

// Golden numbers worked out by hand from the formulas the drawing used inline before they moved here, at 1000 x 800
// with 80 rows: top = 800 * 0.03 = 24, bottom = 800 * 0.9 = 720 (clear of the footer), rowHeight = 696 / 79,
// amplitude = 9 * rowHeight.
const ROW_HEIGHT = 696 / 79
const AMPLITUDE = 9 * ROW_HEIGHT

describe('plotGeometry', () => {
  it('fills the width and insets 3% at the top and 10% at the bottom', () => {
    const geo = plotGeometry(1000, 800, 80)
    expect(geo.x0).toBe(0)
    expect(geo.x1).toBe(1000)
    expect(geo.top).toBeCloseTo(24)
    expect(geo.bottom).toBeCloseTo(720)
    expect(geo.rowHeight).toBeCloseTo(ROW_HEIGHT)
    expect(geo.amplitude).toBeCloseTo(AMPLITUDE)
  })
})

describe('ridgePoint', () => {
  const geo = plotGeometry(1000, 800, 80)

  it('puts the first row at the top and the last row at the bottom when the profile is flat', () => {
    expect(ridgePoint(geo, 0, 0, () => 0)).toEqual({ x: 0, y: geo.top })
    const last = ridgePoint(geo, 79, 1, () => 0)
    expect(last.x).toBe(1000)
    expect(last.y).toBeCloseTo(720)
  })

  it('lifts a point by the profile height times the amplitude', () => {
    const point = ridgePoint(geo, 79, 0.5, () => 0.5)
    expect(point.x).toBe(500)
    expect(point.y).toBeCloseTo(720 - 0.5 * AMPLITUDE)
  })
})

describe('thumbPoint', () => {
  const geo = plotGeometry(1000, 800, 80)

  it('sits at the end of the newest line', () => {
    const point = thumbPoint(geo, 79, 0.5, () => 0.2, 6)
    expect(point.x).toBe(500)
    expect(point.y).toBeCloseTo(720 - 0.2 * AMPLITUDE)
  })

  it('stays inside the right edge by the marker inset when the week is complete', () => {
    expect(thumbPoint(geo, 79, 1, () => 0, 6).x).toBe(994)
  })
})

describe('a scrolled view', () => {
  const view = (up: number) => ({ visibleRows: 30, up })
  const rowHeight = 696 / 29 // 800 high, 30 rows on a screen

  it('holds only the newest rows on one screen, spaced wider, with the newest at the bottom inset', () => {
    const geo = plotGeometry(1000, 800, 80, view(0))
    expect(geo.rowHeight).toBeCloseTo(rowHeight)
    expect(geo.bottom).toBeCloseTo(720)
    expect(ridgePoint(geo, 79, 0, () => 0).y).toBeCloseTo(720)
    expect(ridgePoint(geo, 50, 0, () => 0).y).toBeCloseTo(24) // the oldest row on that first screen
  })

  it('moves every row down by how far the page is scrolled up', () => {
    const rest = plotGeometry(1000, 800, 80, view(0))
    const up = plotGeometry(1000, 800, 80, view(300))
    expect(ridgePoint(up, 79, 0, () => 0).y - ridgePoint(rest, 79, 0, () => 0).y).toBeCloseTo(300)
    expect(up.rowHeight).toBeCloseTo(rest.rowHeight)
  })

  it('puts the oldest row at the top inset when scrolled all the way up, and never past it', () => {
    const range = scrollRange(800, 80, 30)
    expect(range).toBeCloseTo(50 * rowHeight)
    expect(ridgePoint(plotGeometry(1000, 800, 80, view(range)), 0, 0, () => 0).y).toBeCloseTo(24)
    expect(ridgePoint(plotGeometry(1000, 800, 80, view(range * 3)), 0, 0, () => 0).y).toBeCloseTo(24)
    expect(ridgePoint(plotGeometry(1000, 800, 80, view(-50)), 79, 0, () => 0).y).toBeCloseTo(720)
  })

  it('has no scroll when every row fits on the screen', () => {
    expect(scrollRange(800, 20, 30)).toBe(0)
    expect(scrollScreens(20, 30)).toBe(1)
  })

  it('makes the page a screen plus the scroll range, in screens, whatever the height', () => {
    const screens = scrollScreens(80, 30)
    expect(screens).toBeCloseTo(1 + (50 * (1 - INSET_TOP - INSET_BOTTOM)) / 29)
    for (const height of [500, 800, 1300]) expect(scrollRange(height, 80, 30)).toBeCloseTo((screens - 1) * height)
  })
})

describe('weekOnScreen', () => {
  const geo = plotGeometry(1000, 800, 80, { visibleRows: 30, up: 0 })

  it('is true for the weeks on the first screen and false for the ones above it', () => {
    expect(weekOnScreen(geo, 79, 800)).toBe(true)
    expect(weekOnScreen(geo, 50, 800)).toBe(true)
    expect(weekOnScreen(geo, 0, 800)).toBe(false)
  })

  it('counts a week whose base is below the screen but whose ridge is not, and the other way round', () => {
    expect(weekOnScreen(geo, 79, 700)).toBe(true) // base at 720, below 700, ridge rising into view
    const nearTop = plotGeometry(1000, 800, 80, { visibleRows: 30, up: 50 * (696 / 29) })
    expect(weekOnScreen(nearTop, 0, 800)).toBe(true)
    expect(weekOnScreen(nearTop, 79, 800)).toBe(false) // pushed far below
  })

  it('drops a week once its base is above the top of the screen, past the line width', () => {
    const rowOne = plotGeometry(1000, 800, 80, { visibleRows: 30, up: 50 * (696 / 29) - 24 + 1 })
    expect(weekOnScreen(rowOne, 0, 800)).toBe(true) // base at 1 px, a line's width from the top edge
    expect(weekOnScreen({ ...rowOne, top: -10 }, 0, 800)).toBe(false)
  })
})

describe('upToShow', () => {
  const args = { height: 800, rows: 80, visibleRows: 30, margin: 120 }

  it('leaves the scroll alone when the week is already inside the margins', () => {
    expect(upToShow({ ...args, week: 70, up: 0 })).toBe(0)
  })

  it('scrolls up by what it takes to bring an older week to the top margin', () => {
    const next = upToShow({ ...args, week: 30, up: 0 })
    const geo = plotGeometry(1000, 800, 80, { visibleRows: 30, up: next })
    expect(ridgePoint(geo, 30, 0, () => 0).y).toBeCloseTo(120)
  })

  it('scrolls back down for a week pushed below the bottom margin', () => {
    const range = scrollRange(800, 80, 30)
    const next = upToShow({ ...args, week: 55, up: range })
    const geo = plotGeometry(1000, 800, 80, { visibleRows: 30, up: next })
    expect(ridgePoint(geo, 55, 0, () => 0).y).toBeCloseTo(800 - 120)
  })

  it('clamps to the scroll range, so the newest row never rises above its resting place', () => {
    const range = scrollRange(800, 80, 30)
    expect(upToShow({ ...args, week: 79, up: range })).toBe(0)
    expect(upToShow({ ...args, week: 0, up: 0 })).toBeCloseTo(range)
  })
})
