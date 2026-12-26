// Pure helpers for the drawing's hover readout and hover animation: no DOM, React or Vite imports.

export const easeOut = (t: number): number => 1 - (1 - t) ** 3

/** Eased progress 0..1 of an animation `elapsed` ms in; a zero duration is already finished. */
export function hoverProgress(elapsed: number, duration: number): number {
  if (duration <= 0) return 1
  return easeOut(Math.min(1, Math.max(0, elapsed / duration)))
}

/**
 * Where to put the readout box, in host coordinates. It prefers the right of the point and above it, flips to
 * the left when the right would overflow, and is then clamped on both sides (and top and bottom) so it stays
 * inside `margin` of the host. A box wider than the host is pinned to the left margin.
 */
export function clampTip(args: {
  px: number
  py: number
  width: number
  height: number
  tipWidth: number
  tipHeight: number
  margin?: number
}): { left: number; top: number } {
  const { px, py, width, height, tipWidth, tipHeight, margin = 8 } = args
  const right = px + 14
  const left = right + tipWidth > width - margin ? px - 14 - tipWidth : right
  return {
    left: Math.max(margin, Math.min(width - tipWidth - margin, left)),
    top: Math.max(margin, Math.min(height - tipHeight - margin, py - tipHeight - 10)),
  }
}

/** A box's top-left corner moved just far enough to keep the box `margin` px inside the viewport (one bigger than the viewport goes to the top-left margin). */
export function keepInside(args: {
  left: number
  top: number
  width: number
  height: number
  viewportWidth: number
  viewportHeight: number
  margin?: number
}): { left: number; top: number } {
  const { left, top, width, height, viewportWidth, viewportHeight, margin = 8 } = args
  return {
    left: Math.max(margin, Math.min(viewportWidth - width - margin, left)),
    top: Math.max(margin, Math.min(viewportHeight - height - margin, top)),
  }
}

/** A box beside a point: to its right and centred on it vertically, flipped to its left when the right side would not fit, then kept inside the viewport. */
export function placeBeside(args: {
  x: number
  y: number
  width: number
  height: number
  viewportWidth: number
  viewportHeight: number
  gap?: number
  margin?: number
}): { left: number; top: number } {
  const { x, y, width, height, viewportWidth, viewportHeight, gap = 16, margin = 8 } = args
  const right = x + gap
  const left = right + width > viewportWidth - margin ? x - gap - width : right
  return keepInside({ left, top: y - height / 2, width, height, viewportWidth, viewportHeight, margin })
}

/**
 * A box above a point, for a hovercard that follows the cursor along a line: `gap` px clear of the point, its left edge
 * `lead` px left of it (the other way round near the right edge), kept `margin` px inside the viewport. With no room
 * above it goes below the point instead (`below` says so).
 */
export function placeAbove(args: {
  x: number
  y: number
  width: number
  height: number
  viewportWidth: number
  viewportHeight: number
  gap?: number
  lead?: number
  margin?: number
}): { left: number; top: number; below: boolean } {
  const { x, y, width, height, viewportWidth, viewportHeight, gap = 14, lead = 28, margin = 8 } = args
  const left = x - lead + width > viewportWidth - margin ? x + lead - width : x - lead
  const above = y - gap - height
  const below = above < margin
  const top = below ? Math.min(y + gap, viewportHeight - margin - height) : above
  return { left: Math.max(margin, Math.min(viewportWidth - width - margin, left)), top: Math.max(margin, top), below }
}
