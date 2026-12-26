// The cool-to-hot colour the lit line takes up to the marker under the cursor. Pure: no DOM, React or Vite imports.

/** From cool at the ends of the line to hot at the cursor. The dark page uses lighter steps, as the accent does. */
export const HEAT_LIGHT = ['#1f3cff', '#8a3cff', '#ff2d78', '#ff6a1a', '#ffb000'] as const
export const HEAT_DARK = ['#7f93ff', '#b18cff', '#ff6fa5', '#ff9a4d', '#ffd25a'] as const

/** `#rrggbb` as an `rgba()` colour. */
export function withAlpha(hex: string, alpha: number): string {
  const n = Number.parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`
}

/**
 * Colour stops for a linear gradient laid along the trail behind the marker, from the trail's start to the marker: the
 * ramp's cool end at the start and its hot end at the marker. `edgeAlpha` and `centreAlpha` are the opacity at the start
 * and at the marker (a glow fades in from 0 toward the marker; the core line stays 1 all along).
 */
export function trailStops(ramp: readonly string[], edgeAlpha: number, centreAlpha: number): [number, string][] {
  const steps = ramp.length - 1
  return ramp.map((colour, i): [number, string] => {
    const t = i / steps
    return [t, withAlpha(colour, edgeAlpha + (centreAlpha - edgeAlpha) * t)]
  })
}

/**
 * The hot spot's position after `dtMs`, easing toward the cursor: a fixed share of the remaining distance per unit of
 * time, so it takes the same path at any frame rate and slows as it arrives.
 */
export function followHot(current: number, target: number, dtMs: number, tauMs = 70): number {
  return target + (current - target) * Math.exp(-dtMs / tauMs)
}

/** How far the colour reaches either side of the cursor, in px: a share of the width, kept between 140 and 320. */
export function heatRadius(width: number): number {
  return Math.min(320, Math.max(140, width * 0.18))
}
