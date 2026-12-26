import { describe, expect, it } from 'vitest'
import { followHot, HEAT_DARK, HEAT_LIGHT, heatRadius, trailStops, withAlpha } from './heat.ts'

describe('withAlpha', () => {
  it('turns #rrggbb into rgba', () => {
    expect(withAlpha('#ff6a1a', 0.5)).toBe('rgba(255, 106, 26, 0.5)')
    expect(withAlpha('#000000', 1)).toBe('rgba(0, 0, 0, 1)')
  })
})

describe('trailStops', () => {
  const stops = trailStops(HEAT_LIGHT, 0, 0.4)

  it('runs from the ramp\'s cool end at the start of the trail to its hot end at the marker, one stop per colour', () => {
    expect(stops).toHaveLength(HEAT_LIGHT.length)
    expect(stops[0][0]).toBe(0)
    expect(stops[stops.length - 1][0]).toBe(1)
    expect(stops[0][1]).toBe(withAlpha(HEAT_LIGHT[0], 0))
    expect(stops[stops.length - 1][1]).toBe(withAlpha(HEAT_LIGHT[HEAT_LIGHT.length - 1], 0.4))
  })

  it('has positions in order, so the canvas accepts them, and gets stronger toward the marker', () => {
    const positions = stops.map(([p]) => p)
    expect(positions).toEqual([...positions].sort((a, b) => a - b))
    const alphas = stops.map(([, colour]) => Number(/, ([\d.]+)\)$/.exec(colour)?.[1]))
    expect(alphas).toEqual([...alphas].sort((a, b) => a - b))
  })

  it('is opaque all along when both alphas are 1 (the core line stays visible away from the marker)', () => {
    expect(trailStops(HEAT_DARK, 1, 1)[0][1]).toBe(withAlpha(HEAT_DARK[0], 1))
  })
})

describe('followHot', () => {
  it('stays put when no time has passed and when it is already there', () => {
    expect(followHot(100, 400, 0)).toBe(100)
    expect(followHot(400, 400, 16)).toBe(400)
  })

  it('moves toward the target without passing it, faster the further it is', () => {
    const near = followHot(390, 400, 16) - 390
    const far = followHot(0, 400, 16) - 0
    expect(far).toBeGreaterThan(near)
    expect(followHot(0, 400, 16)).toBeLessThan(400)
    expect(followHot(0, 400, 16)).toBeGreaterThan(0)
  })

  it('arrives from the left or the right alike, and gets there after enough time', () => {
    expect(followHot(800, 400, 16)).toBeLessThan(800)
    expect(followHot(0, 400, 2000)).toBeCloseTo(400, 3)
  })

  it('takes the same path whatever the frame rate (two half steps equal one whole)', () => {
    expect(followHot(followHot(0, 400, 8), 400, 8)).toBeCloseTo(followHot(0, 400, 16), 6)
  })
})

describe('heatRadius', () => {
  it('scales with the width, within limits', () => {
    expect(heatRadius(200)).toBe(140)
    expect(heatRadius(1000)).toBeCloseTo(180)
    expect(heatRadius(4000)).toBe(320)
  })
})
