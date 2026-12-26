import { describe, expect, it } from 'vitest'
import { keepInside, placeAbove, placeBeside } from './readout.ts'

const view = { viewportWidth: 1000, viewportHeight: 700 }

describe('keepInside', () => {
  it('leaves a box that already fits where it is', () => {
    expect(keepInside({ ...view, left: 100, top: 80, width: 300, height: 200 })).toEqual({ left: 100, top: 80 })
  })

  it('pulls a box that grew past the right or bottom edge back in, by the margin', () => {
    expect(keepInside({ ...view, left: 800, top: 600, width: 300, height: 200 })).toEqual({ left: 1000 - 300 - 8, top: 700 - 200 - 8 })
  })

  it('pushes a box off the left or top edge back to the margin', () => {
    expect(keepInside({ ...view, left: -40, top: -5, width: 300, height: 200 })).toEqual({ left: 8, top: 8 })
  })

  it('pins a box bigger than the viewport to the top-left margin', () => {
    expect(keepInside({ ...view, left: 300, top: 300, width: 1200, height: 900 })).toEqual({ left: 8, top: 8 })
  })
})

describe('placeBeside', () => {
  const box = { ...view, width: 300, height: 200 }

  it('puts the box to the right of the point, centred on it vertically', () => {
    expect(placeBeside({ ...box, x: 100, y: 350 })).toEqual({ left: 116, top: 250 })
  })

  it('flips to the left of the point when the right side would not fit', () => {
    const { left } = placeBeside({ ...box, x: 900, y: 350 })
    expect(left).toBe(900 - 16 - 300)
  })

  it('stays inside the viewport near the top and the bottom', () => {
    expect(placeBeside({ ...box, x: 100, y: 20 }).top).toBe(8)
    expect(placeBeside({ ...box, x: 100, y: 690 }).top).toBe(700 - 200 - 8)
  })
})

describe('placeAbove', () => {
  const box = { width: 320, height: 200, viewportWidth: 1280, viewportHeight: 800 }

  it('puts the box above the point with its left edge a little left of it, a gap clear of the line', () => {
    expect(placeAbove({ ...box, x: 600, y: 500 })).toEqual({ left: 572, top: 286, below: false })
  })

  it('moves with the point, one pixel for one pixel', () => {
    const a = placeAbove({ ...box, x: 600, y: 500 })
    const b = placeAbove({ ...box, x: 650, y: 480 })
    expect(b.left - a.left).toBe(50)
    expect(b.top - a.top).toBe(-20)
  })

  it('flips to end a little right of the point when the right edge would not fit', () => {
    const { left } = placeAbove({ ...box, x: 1200, y: 500 })
    expect(left).toBe(1200 + 28 - 320)
  })

  it('stays inside the left margin near the left edge', () => {
    expect(placeAbove({ ...box, x: 10, y: 500 }).left).toBe(8)
  })

  it('goes below the line when there is no room above it, and stays on screen at the bottom', () => {
    expect(placeAbove({ ...box, x: 600, y: 100 })).toEqual({ left: 572, top: 114, below: true })
    expect(placeAbove({ ...box, x: 600, y: 100, height: 700 }).top).toBe(800 - 8 - 700)
  })
})
