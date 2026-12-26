import { useEffect, useReducer, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { ACTIVITY_WEEKS } from '../data/activity.ts'
import { MARKERS, partnersFor } from '../data/layers/markers.ts'
import { depthAlpha } from '../lib/depth.ts'
import { type ExploreAction, exploreReducer, REST, scrolledAway, shouldOpen, visibleMarkers } from '../lib/explore.ts'
import { withYear } from '../lib/format.ts'
import { drawProgress } from '../lib/drawin.ts'
import { followHot, HEAT_DARK, HEAT_LIGHT, heatRadius, trailStops, withAlpha } from '../lib/heat.ts'
import { hintSeen, markHintSeen } from '../lib/hint.ts'
import { placeMarkers } from '../lib/layers.ts'
import { type NoteKind, noteKind } from '../lib/notes.ts'
import {
  pickTarget,
  type PlacedMarker,
  type PlotGeometry,
  plotGeometry,
  ridgePoint,
  scrollRange,
  type Target,
  thumbPoint,
  upToShow,
  VISIBLE_ROWS,
  weekOnScreen,
} from '../lib/plot.ts'
import { clampTip, hoverProgress } from '../lib/readout.ts'
import { busyScale, dayAt, weekEnd, weekProfile } from '../lib/ridge.ts'
import { arcControl, endReveal, quadPoint, THREAD_CLICKABLE_AT, threadProgress } from '../lib/threads.ts'
import { type Focus, isArrow, stepFocus } from '../lib/weeknav.ts'
import { type HoverTarget, LayerPopover, type PopoverAnchor } from './LayerPopover'

const ROWS = ACTIVITY_WEEKS.length
const SAMPLES = 220
// Each week's line crosses left to right in DRAW_LINE_MS. Only the weeks that can be on screen draw: the first screen's
// start DRAW_STAGGER_MS after the one behind it, oldest first, and an older week draws itself the first time it scrolls in.
const DRAW_LINE_MS = 700
const DRAW_STAGGER_MS = 15
// While the page scrolls, and this long after, nothing is hovered: the lines are moving under the pointer.
const SCROLL_SETTLE_MS = 160
const HOVER_MS = 700
// The first-visit hint shows this long after the drawing has settled, if nothing has been touched; a pointer move
// shorter than HINT_TRAVEL px does not count (Chrome fires synthetic moves after layout changes).
const HINT_DELAY_MS = 2000
const HINT_TRAVEL = 4
// A day marker (the hovered day, and the thumb on the newest line's end): radius and the ring around it, in CSS px.
const DAY_DOT = 4.5
const DAY_RING = 1.5
// The ball on the lit line under the cursor: its radius, the ring around it and the reach of its glow, in CSS px.
const BALL_RADIUS = 4.5
const BALL_RING = 2
const BALL_GLOW = 16

const SCALE = busyScale(ACTIVITY_WEEKS)
const PROFILES = ACTIVITY_WEEKS.map((week) => weekProfile(week.days, SCALE))
// Where each week's line stops (0..1 of the width): the current week ends at its last recorded day, the rest at 1.
const ENDS = ACTIVITY_WEEKS.map((week) => weekEnd(week.days))

// How much the other lines dim while one is hovered: a translucent fill in the blend's neutral colour.
const DIM_ALPHA = 0.4

/**
 * A musical note with its head centred on (x, y) and its stem rising: a filled head for a quarter, eighth or sixteenth
 * (with one or two flags), a hollow head for a half. A halo in the blend's neutral colour is drawn first, so the note
 * stays legible over the other lines. `scale` enlarges it for the hovered note.
 */
function drawNote(c: CanvasRenderingContext2D, x: number, y: number, kind: NoteKind, ink: string, halo: string, scale = 1) {
  const rx = 3.6 * scale
  const ry = 2.6 * scale
  const stemX = x + rx * 0.9
  const stemTop = y - 15 * scale
  const flags = kind === 'eighth' ? 1 : kind === 'sixteenth' ? 2 : 0
  c.lineCap = 'round'
  c.lineJoin = 'round'
  for (const pass of ['halo', 'ink'] as const) {
    const colour = pass === 'halo' ? halo : ink
    const grow = pass === 'halo' ? 2.2 : 0

    c.beginPath()
    c.ellipse(x, y, rx + grow, ry + grow, -0.4, 0, Math.PI * 2)
    if (kind === 'half' && pass === 'ink') {
      c.fillStyle = halo
      c.fill()
      c.strokeStyle = ink
      c.lineWidth = 1.3 * scale
      c.stroke()
    } else {
      c.fillStyle = colour
      c.fill()
    }

    c.beginPath()
    c.moveTo(stemX, y - 0.5 * scale)
    c.lineTo(stemX, stemTop)
    for (let flag = 0; flag < flags; flag++) {
      const top = stemTop + flag * 3.6 * scale
      c.moveTo(stemX, top)
      c.quadraticCurveTo(stemX + 1.5 * scale, top + 3.5 * scale, stemX + 5.2 * scale, top + 8 * scale)
    }
    c.strokeStyle = colour
    c.lineWidth = 1.3 * scale + grow * 2
    c.stroke()
  }
}

/**
 * Ink and the blend that lets the lines pass over the headline without hiding it. On a light page the canvas is
 * white-filled and multiplied (white changes nothing); on a dark page it is black-filled and screened (black changes
 * nothing). The fill is the blend's neutral colour, not the page colour, which would visibly lift the screened area.
 */
function readPalette(canvas: HTMLCanvasElement) {
  const style = getComputedStyle(document.documentElement)
  const dark = style.getPropertyValue('color-scheme').includes('dark')
  const palette = {
    ink: style.getPropertyValue('--ink').trim() || (dark ? '#eeebe3' : '#161513'),
    fill: dark ? '#000000' : '#ffffff',
    // Cobalt on near-black is too dim to read as the accent, so dark mode uses a lighter blue.
    cobalt: dark ? '#7f93ff' : '#1f3cff',
    // The lit line runs from this cool-to-hot ramp, hottest at the cursor.
    heat: dark ? HEAT_DARK : HEAT_LIGHT,
  }
  canvas.style.mixBlendMode = dark ? 'screen' : 'multiply'
  return palette
}

/**
 * The last 80 weeks of activity as stacked lines, one per week, drawn over the whole positioned parent (the home
 * page), edge to edge and top to bottom. Purely decorative: the canvas and the readout are aria-hidden, and the
 * footer's stats line is separate, hand-edited text. Pointer events are taken from the parent so the canvas never
 * intercepts clicks or text selection.
 */
export function ActivityDrawing({
  paused = false,
  onOpenPlaylist,
  pick = null,
}: {
  paused?: boolean
  onOpenPlaylist: (year: string) => void
  /** A request to take the page to a song and open it (from the playlist panel). */
  pick?: { week: number; id: string; n: number; closesPanel: boolean } | null
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const pulseRef = useRef<HTMLDivElement>(null)
  const hintRef = useRef<HTMLDivElement>(null)

  // What is pinned open, and where the click was. The drawing's effect below runs once (a re-run would restart the
  // draw-in), so it reads the state through a ref, opens things through `openRef`, and is told to redraw through `redrawRef`.
  const [explore, dispatch] = useReducer(exploreReducer, REST)
  const [popoverAt, setPopoverAt] = useState<PopoverAnchor>({ x: 0, y: 0 })
  const exploreRef = useRef(explore)
  const openRef = useRef<(action: ExploreAction, at: PopoverAnchor) => void>(() => {})
  const redrawRef = useRef<() => void>(() => {})
  const closeRef = useRef<() => void>(() => {})
  const revealRef = useRef<(week: number) => void>(() => {})
  // The note under the pointer (or keyboard focus): the surface shows its card, and morphs it into the popover on click.
  const [hoverTarget, setHoverTarget] = useState<HoverTarget | null>(null)
  const hoverRef = useRef<(target: HoverTarget | null) => void>(() => {})
  useEffect(() => {
    openRef.current = (action, at) => {
      setPopoverAt(at)
      dispatch(action)
    }
    hoverRef.current = setHoverTarget
    closeRef.current = () => dispatch({ type: 'close' })
  }, [])
  useEffect(() => {
    exploreRef.current = explore
    redrawRef.current()
  }, [explore])
  // Keyboard exploring: one hidden-until-focused control, arrow keys to move between weeks (Up and Down) and a week's songs
  // (Left and Right), Enter to open. The focused week and song are drawn like a hover; the live region says what they are.
  const [focus, setFocus] = useState<Focus | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const focusRef = useRef<Focus | null>(null)
  // Opening a popover takes focus off the control, which clears `focus`; this keeps the place for when focus comes back.
  const resumeRef = useRef<Focus | null>(null)
  const releasePointerRef = useRef<() => void>(() => {})
  const locateRef = useRef<(week: number, song?: string) => PopoverAnchor>(() => ({ x: 0, y: 0 }))
  useEffect(() => {
    focusRef.current = focus
    if (focus) releasePointerRef.current()
    redrawRef.current()
  }, [focus])
  const describe = (next: Focus) => {
    const week = ACTIVITY_WEEKS[next.week]
    const songs = MARKERS[next.week]
    const song = next.song === null ? undefined : songs[next.song]?.item
    return song
      ? `${song.label}${song.by ? `, ${song.by}` : ''}. Week of ${withYear(week.start)}`
      : `Week of ${withYear(week.start)}, ${songs.length === 0 ? 'no songs' : songs.length === 1 ? '1 song' : `${songs.length} songs`}`
  }
  const onControlKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    const key = event.key
    if (event.nativeEvent.isComposing || !isArrow(key)) return
    event.preventDefault() // the arrows must not scroll the page
    const next = stepFocus({ focus, resume: resumeRef.current, key, rows: ROWS, songsIn: (week) => MARKERS[week].length })
    resumeRef.current = null
    revealRef.current(next.week)
    setFocus(next)
    setAnnouncement(describe(next))
  }
  // Enter, Space, a tap and a screen reader's activation all arrive as a click. It opens the focused week or song, or
  // the newest week when no arrow has been pressed.
  const onControlClick = () => {
    const from = focus ?? resumeRef.current ?? { week: ROWS - 1, song: null }
    resumeRef.current = from
    revealRef.current(from.week)
    const song = from.song === null ? undefined : MARKERS[from.week][from.song]?.item.id
    const at = locateRef.current(from.week, song)
    if (song) openRef.current({ type: 'openSong', week: from.week, song }, at)
    else openRef.current({ type: 'openWeek', week: from.week }, at)
  }

  useEffect(() => {
    const canvas = canvasRef.current
    const pulse = pulseRef.current
    const hint = hintRef.current
    const host = canvas?.parentElement
    const ctx = canvas?.getContext('2d')
    if (!canvas || !pulse || !hint || !host || !ctx) return

    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
    const pointer = { x: 0, y: 0, inside: false, type: 'mouse' }
    let palette = readPalette(canvas)
    let width = 0
    let height = 0
    let frame = 0
    let startedAt: number | null = null // set when the drawing first scrolls into view
    // The hovered week's top stroke is re-drawn left to right from `since`; null when nothing is hovered.
    let hover: { week: number; since: number } | null = null
    let reportedKey = '' // what was last reported to the surface (a note, or a day on a line and where)
    // The lit line's hot spot: it eases toward the cursor (or the hovered note) rather than jumping, so the colour trails it.
    let hotX = 0
    let hotTarget = 0
    let hotWeek: number | null = null
    let lastDrawAt = 0

    // The pulse rides the newest line's end, and the first-visit hint hangs off it. Both start once the draw-in has
    // settled (at the first draw under reduced motion, where there is no draw-in).
    let settledOnce = false
    let seen = hintSeen()
    let hintTimer = 0
    let hintShown = false
    let anchor: { x: number; y: number } | null = null
    hint.textContent = `This is this week. ${matchMedia('(pointer: coarse)').matches ? 'Tap' : 'Hover'} any line.`
    const startHint = () => {
      if (!seen) hintTimer = window.setTimeout(showHint, HINT_DELAY_MS)
    }
    const showHint = () => {
      hintTimer = 0
      hintShown = true
      hint.style.display = 'block'
      schedule()
    }
    // A real interaction after the draw-in settles cancels or dismisses the hint and remembers it. A move that has
    // hardly travelled from where the pointer first showed up is ignored.
    const onActivity = (event: Event) => {
      if (!settledOnce || seen) return
      if (event.type === 'pointermove') {
        const { clientX, clientY } = event as PointerEvent
        if (!anchor) {
          anchor = { x: clientX, y: clientY }
          return
        }
        if (Math.hypot(clientX - anchor.x, clientY - anchor.y) <= HINT_TRAVEL) return
      }
      clearTimeout(hintTimer)
      hintTimer = 0
      hintShown = false
      hint.style.display = 'none'
      seen = true
      markHintSeen()
    }

    // Everything but the hovered week's top stroke, cached so a hover frame is one blit plus a short stroke.
    const layer = document.createElement('canvas')
    const layerCtx = layer.getContext('2d')
    let layerKey = ''

    // When each week's line started drawing (null until it first comes on screen), and the page's scroll.
    const startTimes: (number | null)[] = Array.from({ length: ROWS }, () => null)
    let lastScrollAt = -Infinity
    const upNow = () => {
      const range = scrollRange(height, ROWS, VISIBLE_ROWS)
      return Math.min(range, Math.max(0, range - window.scrollY))
    }
    // The plot as the page is scrolled right now: the newest rows on the first screen, the rest above it.
    const geometry = () => plotGeometry(width, height, ROWS, { visibleRows: VISIBLE_ROWS, up: upNow() })
    // Starts the line of every week that can be on screen and has not been drawn yet: the first screen's in a stagger,
    // oldest first, and any later one the moment it scrolls in.
    const startVisible = (now: number, geo: PlotGeometry) => {
      if (startedAt === null) return
      const first = startTimes.every((time) => time === null)
      let rank = 0
      for (let week = 0; week < ROWS; week++) {
        if (startTimes[week] !== null || !weekOnScreen(geo, week, height)) continue
        startTimes[week] = first ? startedAt + rank * DRAW_STAGGER_MS : now
        rank++
      }
    }
    // How far along the draw-in each week's line is (0..1): all finished under reduced motion, none before it starts.
    const lineProgress = (now: number, week: number) => {
      if (reducedMotion) return 1
      const start = startTimes[week]
      return start === null ? 0 : drawProgress(now - start, 0, 0, DRAW_LINE_MS)
    }
    // Whether any line is still drawing in (a week that has not started does not count: it waits to scroll in).
    const drawingAny = (now: number) => !reducedMotion && startTimes.some((start) => start !== null && now - start < DRAW_LINE_MS)
    // How much of the width a week's line covers right now: the draw-in, never past the week's own end.
    const reveal = (now: number, week: number) => Math.min(lineProgress(now, week), ENDS[week])

    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(draw)
    }

    // A week's markers placed on its line, in CSS px.
    const placeWeek = (geo: PlotGeometry, week: number): PlacedMarker[] => {
      const songs = MARKERS[week]
      const us = placeMarkers(
        songs.map((marker) => marker.day),
        geo.x1 - geo.x0,
        ENDS[week],
      )
      return songs.map((marker, i) => ({ week, id: marker.item.id, ...ridgePoint(geo, week, us[i], PROFILES[week]) }))
    }
    // Whether a week has finished drawing in and is on screen: hover and clicks only see these.
    const shownWeek = (now: number, geo: PlotGeometry) => (week: number) => lineProgress(now, week) === 1 && weekOnScreen(geo, week, height)
    // When the selected song changed, and so when its threads began to draw (each thread then draws itself out to its
    // partner over THREAD_MS, one after another, and the partner's note appears as the line arrives).
    let threadSong: string | null = null
    let threadSince = 0
    const threadAt = (now: number, index: number) => (reducedMotion ? 1 : threadProgress(now - threadSince, index))
    // Where the selected song's partners sit, in the order of its partners (undefined for one that is not on a ridge).
    const threadEndsAligned = (geo: PlotGeometry, song: string): (PlacedMarker | undefined)[] =>
      partnersFor(song).map((partner) => placeWeek(geo, partner.week).find((placed) => placed.id === partner.item.id))
    // The ends that can be clicked: those whose thread has arrived and whose note has appeared.
    const threadEndsFor = (geo: PlotGeometry, song: string, now: number): PlacedMarker[] =>
      threadEndsAligned(geo, song).filter((end, i): end is PlacedMarker => !!end && threadAt(now, i) >= THREAD_CLICKABLE_AT)
    // What is under a point, at the moment it is asked (a click does not wait for a frame).
    const pickAt = (px: number, py: number, pointerType: string, now: number): Target | null => {
      const geo = geometry()
      const pinned = exploreRef.current.week
      const song = exploreRef.current.song
      return pickTarget({
        px,
        py,
        pointerType,
        geo,
        profiles: PROFILES,
        ends: ENDS,
        shown: ROWS,
        visible: shownWeek(now, geo),
        current: hover?.week ?? null,
        markersOf: (week) => placeWeek(geo, week),
        pinned: pinned === null ? [] : placeWeek(geo, pinned),
        threadEnds: song === null ? [] : threadEndsFor(geo, song, now),
      })
    }

    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      width = canvas.clientWidth
      height = canvas.clientHeight
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    const draw = (now: number) => {
      frame = 0
      ctx.clearRect(0, 0, width, height)
      if (width === 0 || height === 0 || !layerCtx) return

      const geo = geometry()
      const { x0, x1, top, rowHeight } = geo
      startVisible(now, geo)
      const animating = drawingAny(now)
      // Weeks that have finished drawing and are on screen: hover only sees these.
      const shownNow = shownWeek(now, geo)
      const scrolling = now - lastScrollAt < SCROLL_SETTLE_MS
      const pointAt = (week: number, u: number) => ridgePoint(geo, week, u, PROFILES[week])

      // The week's line from the left edge to `upTo` (0..1 of the width) as a new path.
      const trace = (c: CanvasRenderingContext2D, week: number, upTo: number, from = 0) => {
        const last = Math.floor(SAMPLES * upTo)
        c.beginPath()
        const start = pointAt(week, from)
        c.moveTo(start.x, start.y)
        for (let i = Math.floor(SAMPLES * from) + 1; i <= last; i++) {
          const { x, y } = pointAt(week, i / SAMPLES)
          c.lineTo(x, y)
        }
        if (last < SAMPLES || upTo < 1) {
          const { x, y } = pointAt(week, upTo)
          c.lineTo(x, y)
        }
      }

      // An accent dot with a ring in the blend's neutral colour (the page, once blended), so it stays visible over the
      // other lines.
      const marker = (c: CanvasRenderingContext2D, x: number, y: number) => {
        c.fillStyle = palette.fill
        c.beginPath()
        c.arc(x, y, DAY_DOT + DAY_RING, 0, Math.PI * 2)
        c.fill()
        c.fillStyle = palette.cobalt
        c.beginPath()
        c.arc(x, y, DAY_DOT, 0, Math.PI * 2)
        c.fill()
      }

      // A week's markers placed on its line (a week's few songs, so cheap), remembered for this frame.
      const placedWeeks = new Map<number, PlacedMarker[]>()
      const placedFor = (week: number): PlacedMarker[] => {
        let placed = placedWeeks.get(week)
        if (!placed) {
          placed = placeWeek(geo, week)
          placedWeeks.set(week, placed)
        }
        return placed
      }
      const open = exploreRef.current
      // The selected song's note and the ends of its threads (its partners' notes), on their ridges. The threads draw
      // themselves out from the selected note when it is chosen; an end can be picked once its thread has arrived.
      if (open.song !== threadSong) {
        threadSong = open.song
        threadSince = now
      }
      const threadsAligned = open.song === null ? [] : partnersFor(open.song).map((partner) => placedFor(partner.week).find((placed) => placed.id === partner.item.id))
      const threadEnds = threadsAligned.filter((end, i): end is PlacedMarker => !!end && threadAt(now, i) >= THREAD_CLICKABLE_AT)
      const threading = threadsAligned.some((end, i) => !!end && threadAt(now, i) < 1)
      const selected = open.song === null || open.week === null ? undefined : placedFor(open.week).find((placed) => placed.id === open.song)

      // What is under the pointer: a marker, or the week whose curve is nearest at its x (sticky to the week already
      // hovered).
      let target: Target | null = null
      // While a popover is pinned open the page behind it takes no hover, so nothing layers over it.
      if (pointer.inside && open.week === null && !scrolling) {
        target = pickTarget({
          px: pointer.x,
          py: pointer.y,
          pointerType: pointer.type,
          geo,
          profiles: PROFILES,
          ends: ENDS,
          shown: ROWS,
          visible: shownNow,
          current: hover?.week ?? null,
          markersOf: placedFor,
          pinned: open.week === null ? [] : placedFor(open.week),
          threadEnds,
        })
      }
      // With the keyboard, the focused week (and song) stands in for the pointer.
      const focused = focusRef.current
      if (!target && open.week === null && focused) {
        const note = focused.song === null ? undefined : placedFor(focused.week)[focused.song]
        target = note ? { kind: 'marker', week: focused.week, marker: note } : { kind: 'ridge', week: focused.week }
      }
      const hot = target ? { week: target.week } : null
      // A new week restarts the animation; moving along the same week does not; leaving clears it.
      if (!hot) hover = null
      else if (hover?.week !== hot.week) hover = { week: hot.week, since: now }
      const progress = hover && !reducedMotion ? hoverProgress(now - hover.since, HOVER_MS) : 1

      // The layer: every week in its resting style, oldest first. Each week is filled before it is stroked, so newer
      // weeks hide the older lines behind them. The stroke tone fades with depth (`depthAlpha`). A week still drawing
      // in is cut off at its own reveal point, fill and stroke alike, so it covers the lines behind it only as far as
      // it has been drawn. The layer changes every frame during the draw-in, so it is cached only once settled.
      const key = `${canvas.width}x${canvas.height}|${Math.round(geo.bottom * 4)}|${palette.ink}|${palette.fill}|${palette.cobalt}`
      if (animating || key !== layerKey) {
        layerKey = animating ? '' : key
        layer.width = canvas.width
        layer.height = canvas.height
        layerCtx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0)
        layerCtx.lineJoin = 'round'
        for (let week = 0; week < ROWS; week++) {
          if (lineProgress(now, week) === 0 || !weekOnScreen(geo, week, height)) continue // not started yet, or scrolled off
          const upTo = reveal(now, week)
          if (upTo === 0) continue // nothing recorded yet
          const base = top + week * rowHeight
          const accent = week === ROWS - 1
          trace(layerCtx, week, upTo)
          layerCtx.lineTo(x0 + (x1 - x0) * upTo, base + 1)
          layerCtx.lineTo(x0, base + 1)
          layerCtx.closePath()
          layerCtx.fillStyle = palette.fill
          layerCtx.fill()
          layerCtx.strokeStyle = accent ? palette.cobalt : palette.ink
          layerCtx.lineWidth = accent ? 1.1 : 0.7
          layerCtx.globalAlpha = accent ? 1 : depthAlpha(week, ROWS)
          trace(layerCtx, week, upTo)
          layerCtx.stroke()
          layerCtx.globalAlpha = 1
          if (accent && lineProgress(now, week) === 1) {
            // The thumb: a resting marker on the end of the newest line, once it has finished drawing in, so the line
            // does not look cut off. Inset from the right edge when the week is complete, so it is never clipped.
            const end = thumbPoint(geo, week, upTo, PROFILES[week], DAY_DOT + DAY_RING)
            marker(layerCtx, end.x, end.y)
          }
        }
      }
      ctx.drawImage(layer, 0, 0, width, height)

      // The week that is lit: the hovered one, else the one pinned open. Every other line dims a little (a translucent fill
      // in the blend's neutral colour over the cached layer) and the lit week is stroked on top, a stroke only, so it
      // never punches a hole in the drawing. Its songs are drawn as notes (the hovered or selected one larger); a week
      // that is neither hovered nor pinned has no notes drawn at all.
      const lit = hot ? hot.week : open.week
      const frameMs = lastDrawAt ? Math.min(100, now - lastDrawAt) : 16
      lastDrawAt = now
      if (target && target.kind !== 'ridge') hotTarget = target.marker.x
      else if (hot) hotTarget = pointer.inside ? Math.min(width * ENDS[hot.week], Math.max(0, pointer.x)) : width * 0.5 * ENDS[hot.week]
      else if (selected) hotTarget = selected.x
      if (hotWeek !== lit) {
        hotWeek = lit
        hotX = hotTarget // a newly lit line starts hot where the cursor is, rather than sliding in from elsewhere
      } else if (lit !== null) {
        hotX = reducedMotion ? hotTarget : followHot(hotX, hotTarget, frameMs)
      }
      const chasing = lit !== null && !reducedMotion && Math.abs(hotX - hotTarget) > 0.5
      // Tell the surface what is hovered, when it changes: a note (its card), or a day on a line (its hovercard, which
      // follows the hot spot along the line, so it is reported again as that moves).
      {
        const at = canvas.getBoundingClientRect()
        let report: HoverTarget | null = null
        if (target && target.kind !== 'ridge') {
          report = { kind: 'note', week: target.week, id: target.marker.id, x: at.left + target.marker.x, y: at.top + target.marker.y }
        } else if (target && lit !== null) {
          // The card sits over the middle of the day under the cursor, so it glides from day to day rather than following every pixel.
          const week = target.week
          const day = pointer.inside ? Math.min(dayAt(pointer.x, x0, x1), Math.floor(ENDS[week] * 7)) : null
          const u = Math.min(ENDS[week], day === null ? 0.5 : (day + 0.5) / 7)
          const point = pointAt(week, u)
          report = { kind: 'day', week, day, x: at.left + point.x, y: at.top + point.y }
        }
        const key = report === null ? '' : report.kind === 'note' ? `note:${report.id}` : `day:${report.week}:${report.day}:${Math.round(report.x)}:${Math.round(report.y)}`
        if (key !== reportedKey) {
          reportedKey = key
          hoverRef.current(report)
        }
      }
      if (lit !== null) {
        ctx.globalAlpha = DIM_ALPHA
        ctx.fillStyle = palette.fill
        ctx.fillRect(0, 0, width, height)
        ctx.globalAlpha = 1

        // The lit line: a trail behind the marker, from cool at its start to hot at the marker, where it stops: a glow of three
        // widening, fading strokes, then the line itself. The rest of the line, past the marker, stays an ordinary line.
        // The trail grows from the left edge as the hover begins (`progress`), and the marker is the cursor's spot.
        const reach = heatRadius(width)
        const markerX = Math.min(width * ENDS[lit], Math.max(0, hotX))
        const markerU = (markerX - x0) / (x1 - x0)
        const trailEnd = markerU * progress
        const trail = (edgeAlpha: number, centreAlpha: number) => {
          const gradient = ctx.createLinearGradient(markerX - reach, 0, markerX, 0)
          for (const [position, colour] of trailStops(palette.heat, edgeAlpha, centreAlpha)) gradient.addColorStop(position, colour)
          return gradient
        }
        ctx.lineJoin = 'round'
        ctx.lineCap = 'round'
        if (trailEnd < ENDS[lit]) {
          trace(ctx, lit, ENDS[lit], trailEnd)
          ctx.lineWidth = 1
          ctx.strokeStyle = palette.ink
          ctx.globalAlpha = 0.55
          ctx.stroke()
          ctx.globalAlpha = 1
        }
        trace(ctx, lit, trailEnd)
        for (const [lineWidth, alpha] of [
          [16, 0.1],
          [9, 0.18],
          [4.5, 0.3],
        ]) {
          ctx.lineWidth = lineWidth
          ctx.strokeStyle = trail(0, alpha)
          ctx.stroke()
        }
        ctx.lineWidth = 1.6
        ctx.strokeStyle = trail(1, 1)
        ctx.stroke()

        // The cursor's spot on the line: a small ball in the ramp's hot colour with a glow, which the day card follows.
        if (target?.kind === 'ridge' && pointer.inside) {
          const ballX = markerX
          const ballY = pointAt(lit, markerU).y
          const hotColour = palette.heat[palette.heat.length - 1]
          const glow = ctx.createRadialGradient(ballX, ballY, 0, ballX, ballY, BALL_GLOW)
          glow.addColorStop(0, withAlpha(hotColour, 0.55))
          glow.addColorStop(1, withAlpha(hotColour, 0))
          ctx.fillStyle = glow
          ctx.beginPath()
          ctx.arc(ballX, ballY, BALL_GLOW, 0, Math.PI * 2)
          ctx.fill()
          ctx.fillStyle = palette.fill
          ctx.beginPath()
          ctx.arc(ballX, ballY, BALL_RADIUS + BALL_RING, 0, Math.PI * 2)
          ctx.fill()
          ctx.fillStyle = hotColour
          ctx.beginPath()
          ctx.arc(ballX, ballY, BALL_RADIUS, 0, Math.PI * 2)
          ctx.fill()
        }

        const sparse: PlacedMarker[][] = []
        for (const week of [hot?.week ?? null, open.week]) if (week !== null) sparse[week] = placedFor(week)
        const hoveredId = target && target.kind !== 'ridge' ? target.marker.id : null
        // Thin accent threads from the selected note up and over to each of its partners, each drawing itself out along its arc.
        if (selected) {
          ctx.strokeStyle = palette.cobalt
          ctx.lineWidth = 1
          ctx.globalAlpha = 0.85
          threadsAligned.forEach((end, i) => {
            const reached = threadAt(now, i)
            if (!end || reached <= 0) return
            const control = arcControl(selected, end)
            ctx.beginPath()
            ctx.moveTo(selected.x, selected.y)
            for (let step = 1; step <= 36; step++) {
              const point = quadPoint(selected, control, end, (reached * step) / 36)
              ctx.lineTo(point.x, point.y)
            }
            ctx.stroke()
          })
          ctx.globalAlpha = 1
        }
        ctx.globalAlpha = progress
        for (const placed of visibleMarkers({ hoverWeek: hot?.week ?? null, openWeek: open.week, markersByWeek: sparse })) {
          const larger = placed.id === hoveredId || placed.id === open.song
          drawNote(ctx, placed.x, placed.y, noteKind(placed.id), palette.cobalt, palette.fill, larger ? 1.35 : 1)
        }
        ctx.globalAlpha = 1
        // A thread's end note appears as its line arrives (growing in as it fades up), and stays wherever the pointer is.
        threadsAligned.forEach((end, i) => {
          const reveal = end ? endReveal(threadAt(now, i)) : 0
          if (!end || reveal <= 0) return
          ctx.globalAlpha = reveal
          drawNote(ctx, end.x, end.y, noteKind(end.id), palette.cobalt, palette.fill, (end.id === hoveredId ? 1.35 : 1) * (0.6 + 0.4 * reveal))
          ctx.globalAlpha = 1
        })
      }

      // The pulse sits on the newest line's end, where the thumb is drawn; the hint hangs off it.
      const newest = ROWS - 1
      const thumb = thumbPoint(geo, newest, ENDS[newest], PROFILES[newest], DAY_DOT + DAY_RING)
      pulse.style.setProperty('--x', `${thumb.x}px`)
      pulse.style.setProperty('--y', `${thumb.y}px`)
      pulse.style.setProperty('--pulse-color', palette.cobalt)
      // Scrolled up, the newest line (and so the pulse and what hangs off it) is below the screen: hidden, out of the tab order too.
      const pulseVisible = thumb.y <= height
      pulse.style.visibility = pulseVisible ? '' : 'hidden'
      hint.style.visibility = pulseVisible ? '' : 'hidden'
      if (!settledOnce && (reducedMotion || (startedAt !== null && lineProgress(now, newest) === 1))) {
        settledOnce = true
        pulse.dataset.live = ''
        startHint()
      }
      if (hintShown) {
        const { left, top: above } = clampTip({
          px: thumb.x,
          py: thumb.y,
          width,
          height,
          tipWidth: hint.offsetWidth,
          tipHeight: hint.offsetHeight,
        })
        hint.style.left = `${left}px`
        hint.style.top = `${above}px`
      }

      if (animating || progress < 1 || chasing || threading || scrolling) schedule()
    }

    const setPointer = (event: PointerEvent) => {
      const box = canvas.getBoundingClientRect()
      pointer.x = event.clientX - box.left
      pointer.y = event.clientY - box.top
      pointer.inside = true
      pointer.type = event.pointerType
      schedule()
    }
    // The press closes the popover before its click arrives, and its threads go with it, so a thread's end note is picked
    // on the press.
    let pressedEnd: Target | null = null
    const onDown = (event: PointerEvent) => {
      setPointer(event)
      const target = pickAt(pointer.x, pointer.y, pointer.type, performance.now())
      pressedEnd = target?.kind === 'threadEnd' ? target : null
    }
    const clearPointer = () => {
      pointer.inside = false
      schedule()
    }
    // A touch ends with a pointerleave right after the tap, which would hide the readout it just showed.
    const onLeave = (event: PointerEvent) => {
      if (event.pointerType !== 'touch') clearPointer()
    }
    // On touch the readout stays until a tap lands somewhere else on the page.
    const onDocumentDown = (event: PointerEvent) => {
      if (!host.contains(event.target as Node)) clearPointer()
    }

    // A click on a note opens its song, on a ridge its week. On touch the first tap only previews it (the pointerdown
    // already lit the week and showed the card) and a second tap on the same thing opens it. Clicks on links, buttons and
    // the popover, clicks that end a text selection, double-clicks, and clicks before the draw-in ends open nothing.
    let lastTap = ''
    const onClick = (event: MouseEvent) => {
      const box = canvas.getBoundingClientRect()
      const now = performance.now()
      const target = pressedEnd ?? pickAt(event.clientX - box.left, event.clientY - box.top, pointer.type, now)
      const selection = window.getSelection()
      const opens = shouldOpen({
        onInteractive: (event.target as Element | null)?.closest('a, button, input, textarea, select, [role="dialog"]') != null,
        selectionCollapsed: !selection || selection.isCollapsed,
        detail: event.detail,
        drawnIn: reducedMotion || (startedAt !== null && !drawingAny(now)),
      })
      if (!opens || !target) return
      if (pointer.type === 'touch' && target.kind !== 'threadEnd') {
        const tapped = target.kind === 'ridge' ? `week:${target.week}` : target.marker.id
        if (tapped !== lastTap) {
          lastTap = tapped
          return
        }
        lastTap = ''
      }
      const at: PopoverAnchor = { x: event.clientX, y: event.clientY }
      if (target.kind === 'ridge') openRef.current({ type: 'openWeek', week: target.week }, at)
      else openRef.current({ type: 'openSong', week: target.week, song: target.marker.id }, at)
    }

    host.addEventListener('pointermove', setPointer)
    host.addEventListener('pointerdown', onDown)
    host.addEventListener('pointerleave', onLeave)
    host.addEventListener('pointercancel', clearPointer)
    host.addEventListener('click', onClick)
    document.addEventListener('pointerdown', onDocumentDown)
    document.addEventListener('pointermove', onActivity)
    document.addEventListener('pointerdown', onActivity)
    document.addEventListener('keydown', onActivity)

    // Resizing clears the canvas, so draw straight away rather than waiting a frame with it blank.
    const resizeObserver = new ResizeObserver(() => {
      cancelAnimationFrame(frame)
      frame = 0
      resize()
      draw(performance.now())
    })
    resizeObserver.observe(canvas)

    const onTheme = () => {
      palette = readPalette(canvas)
      schedule()
    }
    const themeObserver = new MutationObserver(onTheme)
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    const colorScheme = matchMedia('(prefers-color-scheme: dark)')
    colorScheme.addEventListener('change', onTheme)

    let visibility: IntersectionObserver | undefined
    if (!reducedMotion) {
      visibility = new IntersectionObserver(
        (entries) => {
          if (!entries.some((entry) => entry.isIntersecting)) return
          startedAt = performance.now()
          visibility?.disconnect()
          schedule()
        },
        { threshold: 0.15 },
      )
      visibility.observe(canvas)
    }

    redrawRef.current = schedule
    releasePointerRef.current = () => {
      pointer.inside = false
    }
    // Where a week (or one of its songs) is on screen, in viewport px, for a popover opened from the keyboard.
    locateRef.current = (week, song) => {
      const geo = geometry()
      const box = canvas.getBoundingClientRect()
      const note = song ? placeWeek(geo, week).find((placed) => placed.id === song) : undefined
      const at = note ?? ridgePoint(geo, week, Math.min(0.5, ENDS[week]), PROFILES[week])
      return { x: box.left + at.x, y: box.top + at.y }
    }
    // Scrolling moves every line under the pointer, so a pinned popover (anchored where it was opened) closes, and
    // hovering waits until the page settles. A scroll event arrives a frame after the scroll, so `revealRef` records where
    // it left the page and its own event closes nothing. Measured from the bottom, which `Home` holds through a resize.
    const fromBottom = () => document.documentElement.scrollHeight - window.innerHeight - window.scrollY
    let restsAt = fromBottom()
    const onScroll = () => {
      lastScrollAt = performance.now()
      const at = fromBottom()
      if (exploreRef.current.week !== null && scrolledAway(restsAt, at)) closeRef.current()
      restsAt = at
      schedule()
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    // Scrolls the page just enough that a week (focused from the keyboard) is on screen, clear of the edges.
    revealRef.current = (week) => {
      const range = scrollRange(height, ROWS, VISIBLE_ROWS)
      const up = upNow()
      const target = upToShow({ week, up, height, rows: ROWS, visibleRows: VISIBLE_ROWS, margin: height * 0.2 })
      if (target === up) return
      window.scrollTo(0, range - target)
      restsAt = fromBottom()
    }
    resize()
    schedule()

    return () => {
      window.removeEventListener('scroll', onScroll)
      revealRef.current = () => {}
      redrawRef.current = () => {}
      releasePointerRef.current = () => {}
      cancelAnimationFrame(frame)
      clearTimeout(hintTimer)
      hint.style.display = 'none'
      delete pulse.dataset.live
      document.removeEventListener('pointermove', onActivity)
      document.removeEventListener('pointerdown', onActivity)
      document.removeEventListener('keydown', onActivity)
      host.removeEventListener('pointermove', setPointer)
      host.removeEventListener('pointerdown', onDown)
      host.removeEventListener('pointerleave', onLeave)
      host.removeEventListener('pointercancel', clearPointer)
      host.removeEventListener('click', onClick)
      document.removeEventListener('pointerdown', onDocumentDown)
      resizeObserver.disconnect()
      themeObserver.disconnect()
      colorScheme.removeEventListener('change', onTheme)
      visibility?.disconnect()
    }
  }, [])

  // Taking you to a song from the playlist panel: scroll its week into view, then open its card where its note is.
  useEffect(() => {
    if (!pick) return
    revealRef.current(pick.week)
    const at = locateRef.current(pick.week, pick.id)
    // A closing panel has the page still pushed left: place the card where the note will be once it has slid back.
    const pushed = pick.closesPanel ? (canvasRef.current?.getBoundingClientRect().left ?? 0) : 0
    openRef.current({ type: 'openSong', week: pick.week, song: pick.id }, { x: at.x - pushed, y: at.y })
  }, [pick])

  return (
    <>
      <canvas ref={canvasRef} aria-hidden="true" className="activity-canvas" />
      <div ref={pulseRef} aria-hidden="true" className="now-pulse" data-paused={paused ? '' : undefined} />
      <div ref={hintRef} role="status" className="now-hint" />
      <button type="button" className="explore-control" onKeyDown={onControlKey} onClick={onControlClick} onBlur={() => setFocus(null)}>
        Explore weeks with arrow keys
      </button>
      <div role="status" aria-live="polite" className="sr-only">
        {announcement}
      </div>
      <LayerPopover
        state={explore}
        hover={hoverTarget}
        anchor={popoverAt}
        onBack={() => dispatch({ type: 'back' })}
        onClose={() => dispatch({ type: 'close' })}
        onPickSong={(week, id) => dispatch({ type: 'openSong', week, song: id })}
        onOpenPlaylist={(year) => {
          dispatch({ type: 'close' })
          onOpenPlaylist(year)
        }}
      />
    </>
  )
}
