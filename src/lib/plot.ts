// Plot geometry for the ridge drawing, shared by the canvas and the elements laid over it, and the hit-test that
// says what is under the pointer. Pure: no DOM, React or Vite imports.
import { HOVER_CLEAR_DISTANCE, HOVER_STICK, HOVER_SWITCH_MARGIN, nearestLine } from './ridge.ts'

/** The top and bottom inset, as a fraction of the height. The lines pass over the header and headline, but the newest one stops above the footer row. */
export const INSET_TOP = 0.03
export const INSET_BOTTOM = 0.1
/** Peak height as a multiple of the row spacing, so the proportions hold as the rows spread over the screen. */
export const AMPLITUDE_ROWS = 9

export type PlotGeometry = {
  x0: number
  x1: number
  /** Where row 0 sits (it can be above the screen when only the newest rows are on one). */
  top: number
  /** Where the newest row sits. */
  bottom: number
  rowHeight: number
  amplitude: number
}

/** How many rows one screen holds at rest on the home page: the newest ones; the older ones are above, reached by scrolling. */
export const VISIBLE_ROWS = 45
/** The tallest a ridge can rise above its row, as a multiple of the amplitude (`weekProfile` caps its height at 1.25). */
const PEAK = 1.25

/** Which rows a screen holds and how far the page is scrolled up from its bottom, in px (0 shows the newest rows). */
export type PlotView = { visibleRows: number; up: number }

/** The top and bottom row positions at rest, and the spacing, for a screen that holds `visible` rows. */
function frame(height: number, visible: number) {
  const top = height * INSET_TOP
  const bottom = height * (1 - INSET_BOTTOM)
  return { top, bottom, rowHeight: (bottom - top) / (visible - 1) }
}

/** How far the page can be scrolled up from the bottom, in px: the rows that do not fit on one screen. */
export function scrollRange(height: number, rows: number, visibleRows: number): number {
  const visible = Math.min(rows, visibleRows)
  return (rows - visible) * frame(height, visible).rowHeight
}

/** The page's height in screens: one, plus the scroll range. It does not depend on the screen's height. */
export function scrollScreens(rows: number, visibleRows: number): number {
  const visible = Math.min(rows, visibleRows)
  return 1 + ((rows - visible) * (1 - INSET_TOP - INSET_BOTTOM)) / (visible - 1)
}

/**
 * The plot fills the whole canvas across. With no `view` every row fits on the screen, between the insets. With one, the
 * screen holds `visibleRows` rows and the rest are above it: the newest row sits at the bottom inset, moved down by `up`
 * (clamped to the scroll range) as the page is scrolled up.
 */
export function plotGeometry(width: number, height: number, rows: number, view?: PlotView): PlotGeometry {
  const visible = view ? Math.min(rows, view.visibleRows) : rows
  const { bottom: rest, rowHeight } = frame(height, visible)
  const up = view ? Math.min(scrollRange(height, rows, view.visibleRows), Math.max(0, view.up)) : 0
  const bottom = rest + up
  return { x0: 0, x1: width, top: bottom - (rows - 1) * rowHeight, bottom, rowHeight, amplitude: rowHeight * AMPLITUDE_ROWS }
}

/** Whether a row can show on a screen `height` high: its base is no higher than the top edge and its ridge reaches in from below. */
export function weekOnScreen(geo: PlotGeometry, week: number, height: number): boolean {
  const base = geo.top + week * geo.rowHeight
  return base >= -2 && base - geo.amplitude * PEAK <= height
}

/**
 * The scroll (`up`) that brings `week`'s row inside `margin` px of the top and bottom edges, or `up` itself when it is
 * already there, kept within the scroll range.
 */
export function upToShow(args: { week: number; up: number; height: number; rows: number; visibleRows: number; margin: number }): number {
  const { week, up, height, rows, visibleRows, margin } = args
  const geo = plotGeometry(0, height, rows, { visibleRows, up })
  const y = geo.top + week * geo.rowHeight
  const next = y < margin ? up + (margin - y) : y > height - margin ? up - (y - (height - margin)) : up
  return Math.min(scrollRange(height, rows, visibleRows), Math.max(0, next))
}

/** A point on a week's line: `u` runs 0..1 across the plot, and `profile(u)` is the line's height there. */
export function ridgePoint(
  geo: PlotGeometry,
  week: number,
  u: number,
  profile: (u: number) => number,
): { x: number; y: number } {
  return {
    x: geo.x0 + (geo.x1 - geo.x0) * u,
    y: geo.top + week * geo.rowHeight - profile(u) * geo.amplitude,
  }
}

/**
 * Where the marker on the end of a line sits: the line's end at `end` (0..1), kept `inset` px inside the right edge so
 * a complete week's marker is never clipped.
 */
export function thumbPoint(
  geo: PlotGeometry,
  week: number,
  end: number,
  profile: (u: number) => number,
  inset: number,
): { x: number; y: number } {
  const point = ridgePoint(geo, week, end, profile)
  return { x: Math.min(point.x, geo.x1 - inset), y: point.y }
}

/** A marker placed on the canvas: its week, where it is in CSS px, and an id that is unique among markers. */
export type PlacedMarker = { week: number; x: number; y: number; id: string }

/** What is under the pointer: a thread end, a marker, or just a ridge. */
export type Target =
  | { kind: 'threadEnd'; week: number; marker: PlacedMarker }
  | { kind: 'marker'; week: number; marker: PlacedMarker }
  | { kind: 'ridge'; week: number }

/** How close the pointer must be to a marker or thread end, in CSS px: a finger needs more room than a mouse. */
export const MOUSE_REACH = HOVER_CLEAR_DISTANCE
export const TOUCH_REACH = 32

function nearest(markers: readonly PlacedMarker[], px: number, py: number, reach: number): PlacedMarker | null {
  let best: PlacedMarker | null = null
  let bestDistance = reach
  for (const marker of markers) {
    const distance = Math.hypot(marker.x - px, marker.y - py)
    if (distance <= bestDistance) {
      best = marker
      bestDistance = distance
    }
  }
  return best
}

/**
 * What is under the pointer, so hover, click and touch all agree without waiting for a frame. The ridge is the week
 * whose line is nearest at the pointer's x (sticky to `current`, as hover always was), over the weeks that have drawn
 * in (`shown`, oldest first), leaving out lines hidden under a newer ridge's fill. Then, in order: a thread end within reach, a marker within reach (of the picked ridge's
 * markers and the `pinned` ones, which stay pickable wherever the pointer is), and the ridge itself. Null when none.
 */
export function pickTarget(args: {
  px: number
  py: number
  pointerType: string
  geo: PlotGeometry
  profiles: readonly ((u: number) => number)[]
  ends: readonly number[]
  shown: number
  current: number | null
  markersOf: (week: number) => readonly PlacedMarker[]
  pinned?: readonly PlacedMarker[]
  threadEnds?: readonly PlacedMarker[]
  /** Weeks it returns false for have no line to pick (scrolled off the screen). All weeks when omitted. */
  visible?: (week: number) => boolean
}): Target | null {
  const { px, py, geo, profiles, ends, shown, current, markersOf, pinned = [], threadEnds = [], visible } = args
  const reach = args.pointerType === 'touch' ? TOUCH_REACH : MOUSE_REACH

  const u = Math.min(1, Math.max(0, (px - geo.x0) / (geo.x1 - geo.x0)))
  // A week that ends left of the pointer has no line there: Infinity makes it unreachable.
  const linesY = Array.from({ length: shown }, (_, week) => (u > ends[week] || (visible && !visible(week)) ? Infinity : ridgePoint(geo, week, u, profiles[week]).y))
  // Each ridge is filled below its line, down to its base, and a newer ridge's fill hides what is behind it. A line under a
  // newer ridge's fill is not on screen there, so it cannot be picked, or hovering seemingly empty space would light it.
  const curveYs = linesY.map((y, week) => {
    for (let newer = week + 1; newer < linesY.length; newer++) {
      if (linesY[newer] <= y && y <= geo.top + newer * geo.rowHeight + 1) return Infinity
    }
    return y
  })
  const week = nearestLine({
    py,
    curveYs,
    current,
    stick: HOVER_STICK,
    switchMargin: HOVER_SWITCH_MARGIN,
    clearDistance: HOVER_CLEAR_DISTANCE,
  })

  const end = nearest(threadEnds, px, py, reach)
  if (end) return { kind: 'threadEnd', week: end.week, marker: end }
  const marker = nearest([...(week === null ? [] : markersOf(week)), ...pinned], px, py, reach)
  if (marker) return { kind: 'marker', week: marker.week, marker }
  return week === null ? null : { kind: 'ridge', week }
}
