import { useCallback, useEffect, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { ACTIVITY_WEEKS } from '../data/activity.ts'
import { MARKERS, partnersFor } from '../data/layers/markers.ts'
import { LISTENING_SINCE, playsFor } from '../data/listening.ts'
import { primaryArtist } from '../lib/artist.ts'
import { assetUrl } from '../lib/assets.ts'
import { type ExploreState, shouldHandleEsc } from '../lib/explore.ts'
import { dayFigures, dayTitle, type Figure, weekFigures } from '../lib/figures.ts'
import { withYear } from '../lib/format.ts'
import type { LayerItem } from '../lib/layers.ts'
import { playsLine } from '../lib/listening.ts'
import { pushView, settle, type Stacked } from '../lib/layerStack.ts'
import { clampTip, keepInside, placeAbove, placeBeside } from '../lib/readout.ts'

/** Where a popover opened from a click goes first, in viewport px. */
export type PopoverAnchor = { x: number; y: number }
/**
 * What is under the pointer (or keyboard focus), in viewport px: a note, whose card shows its cover, or a day on a line,
 * whose hovercard follows the cursor along it (`day` is null for a keyboard-focused week, which shows the week).
 */
export type HoverTarget = { kind: 'note'; week: number; id: string; x: number; y: number } | { kind: 'day'; week: number; day: number | null; x: number; y: number }

type View =
  | { kind: 'card'; week: number; id: string }
  | { kind: 'song'; week: number; id: string }
  | { kind: 'week'; week: number }
  | { kind: 'day'; week: number }

type Props = {
  state: ExploreState
  hover: HoverTarget | null
  anchor: PopoverAnchor
  onBack: () => void
  onClose: () => void
  onPickSong: (week: number, id: string) => void
  onOpenPlaylist: (year: string) => void
}

/** How long a view takes to fade out (the same as the exit transition in index.css). */
const LEAVE_MS = 160
/** The songs a hovercard lists before "+N more": it follows the cursor, so it stays short. */
const HOVER_SONGS = 4
const viewKey = (view: View | null) => (view === null ? '' : view.kind === 'week' || view.kind === 'day' ? `${view.kind}:${view.week}` : `${view.kind}:${view.id}`)
const itemOf = (week: number, id: string): LayerItem | undefined => MARKERS[week]?.find((marker) => marker.item.id === id)?.item

function Icon({ name }: { name: Figure['icon'] | 'github' | 'music' }) {
  return <img className="layer-icon" src={assetUrl(`/layers/icons/${name}.svg`, import.meta.env.BASE_URL)} alt="" width={22} height={22} />
}

const stroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
export const Close = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" {...stroke}>
    <path d="M3 3l8 8M11 3l-8 8" />
  </svg>
)
const Arrow = ({ dir }: { dir: 'left' | 'right' }) => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" {...stroke}>
    <path d={dir === 'right' ? 'M3 8h10M9 4l4 4-4 4' : 'M13 8H3M7 4L3 8l4 4'} />
  </svg>
)

function Cover({ item, size }: { item: LayerItem; size: 'row' | 'card' | 'track' }) {
  return (
    <div className="layer-art" data-size={size}>
      {item.cover ? (
        <img src={assetUrl(`/layers/songs/${item.cover}`, import.meta.env.BASE_URL)} alt="" />
      ) : (
        <div className="layer-nocover" aria-hidden="true">
          &#9834;
        </div>
      )}
    </div>
  )
}

/** The header: the title (with a back arrow in the track view) and the close button. A hovercard has no buttons. */
function Header({ title, onBack, onClose }: { title: string; onBack?: () => void; onClose?: () => void }) {
  return (
    <div className="layer-header">
      {onBack ? (
        <button type="button" onClick={onBack} className="layer-back">
          <Arrow dir="left" />
          <strong>{title}</strong>
          <span className="sr-only">, back to the week</span>
        </button>
      ) : (
        <strong>{title}</strong>
      )}
      {onClose && (
        <button type="button" onClick={onClose} aria-label="Close" className="layer-close">
          <Close />
        </button>
      )}
    </div>
  )
}

/** A song in a list: its cover, title and artist, and (when it can be opened) an arrow that shows on hover. */
export function SongRow({ item, onOpen }: { item: LayerItem; onOpen?: () => void }) {
  const inner = (
    <>
      <Cover item={item} size="row" />
      <span className="layer-row-text">
        <span>{item.label}</span>
        {item.by && <span>{item.by}</span>}
      </span>
      {onOpen && (
        <span className="layer-row-arrow">
          <Arrow dir="right" />
        </span>
      )}
    </>
  )
  return onOpen ? (
    <button type="button" onClick={onOpen} className="layer-song-row">
      {inner}
    </button>
  ) : (
    <div className="layer-song-row">{inner}</div>
  )
}

/** The day card and the week popover: "Github activity" rows, then the songs discovered, along a vertical rail. */
function Panel(props: {
  title: string
  figures: Figure[]
  week: number
  limit?: number
  onClose?: () => void
  onPickSong?: (week: number, id: string) => void
}) {
  const { title, figures, week, limit, onClose, onPickSong } = props
  const songs = MARKERS[week].map((marker) => marker.item)
  const shown = limit === undefined ? songs : songs.slice(0, limit)
  return (
    <div className="layer-content layer-panel">
      <Header title={title} onClose={onClose} />
      <span className="layer-rail" aria-hidden="true" />
      <div className="layer-sections">
        <section>
          <h2 className="layer-section-title">
            <Icon name="github" />
            Github activity
          </h2>
          {figures.map((figure) => (
            <p key={figure.icon} className="layer-figure">
              <Icon name={figure.icon} />
              {figure.text}
            </p>
          ))}
        </section>
        {songs.length > 0 && (
          <section>
            <h2 className="layer-section-title">
              <Icon name="music" />
              Songs discovered
            </h2>
            <ul className="layer-list" data-pinned={onPickSong ? '' : undefined}>
              {shown.map((item) => (
                <li key={item.id}>
                  <SongRow item={item} onOpen={onPickSong ? () => onPickSong(week, item.id) : undefined} />
                </li>
              ))}
              {shown.length < songs.length && <li className="layer-more">+{songs.length - shown.length} more</li>}
            </ul>
          </section>
        )}
      </div>
    </div>
  )
}

type BodyProps = {
  view: View
  day: number | null
  onBack: () => void
  onClose: () => void
  onPickSong: (week: number, id: string) => void
  onOpenPlaylist: (year: string) => void
}

/** What a view looks like: the hover card over a note, the day card on a line, the song's track card, or the week. */
function Body({ view, day, onBack, onClose, onPickSong, onOpenPlaylist }: BodyProps) {
  if (view.kind === 'card') {
    const item = itemOf(view.week, view.id)
    return item ? (
      <div className="layer-content layer-note">
        <Cover item={item} size="card" />
        <div className="layer-text">
          <strong>{item.label}</strong>
          {item.by && <span>{item.by}</span>}
          {item.album && <span>{item.album}</span>}
          <span>{item.detail ? `${item.detail} on ${withYear(item.date)}` : withYear(item.date)}</span>
          <span>{playsLine(playsFor(item.id), LISTENING_SINCE)}</span>
        </div>
      </div>
    ) : null
  }

  const week = ACTIVITY_WEEKS[view.week]
  if (view.kind === 'day') {
    return (
      <Panel
        title={day === null ? `Week of ${withYear(week.start)}` : dayTitle(week.start, day)}
        figures={day === null ? weekFigures(week) : dayFigures(week, day)}
        week={view.week}
        limit={HOVER_SONGS}
      />
    )
  }
  if (view.kind === 'week') {
    return <Panel title={`Week of ${withYear(week.start)}`} figures={weekFigures(week)} week={view.week} onClose={onClose} onPickSong={onPickSong} />
  }

  const item = itemOf(view.week, view.id)
  if (!item) return null
  const partners = partnersFor(item.id)
  return (
    <div className="layer-content layer-track">
      <Header title="Track" onBack={onBack} onClose={onClose} />
      <div className="layer-track-main">
        <Cover item={item} size="track" />
        <div className="layer-track-text">
          <div className="layer-track-top">
            <strong>{item.label}</strong>
            {item.by && <span>{item.by}</span>}
            {item.album && <span>{item.album}</span>}
          </div>
          <div className="layer-track-bottom">
            <span>{playsLine(playsFor(item.id), LISTENING_SINCE)}</span>
            <span className="layer-track-year">
              Playlist:{' '}
              <button type="button" className="layer-year" onClick={() => onOpenPlaylist(item.date.slice(0, 4))}>
                {item.date.slice(0, 4)}
              </button>
            </span>
          </div>
        </div>
      </div>
      {partners.length > 0 && (
        <section className="layer-more-by">
          <h2 className="layer-section-title">More by {item.by ? primaryArtist(item.by) : 'this artist'}</h2>
          <ul className="layer-list" data-pinned="">
            {partners.map((partner) => (
              <li key={partner.item.id}>
                <SongRow item={partner.item} onOpen={() => onPickSong(partner.week, partner.item.id)} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

/**
 * The one surface over the home drawing: the hover card over a note, and the pinned popover a click opens, are the same
 * element. Clicking morphs it where it stands, its size and position tweening (index.css) while the old content blurs out
 * and the new blurs in; it scales and fades in when it first appears and out when it goes, as the modal and card-resize
 * transitions on transitions.dev do. A pinned popover stays until it is closed: Esc steps back (song to week, week to
 * nothing), the Close button or a press outside closes it, focus moves in and returns when it closes, Tab stays inside.
 * It is a portal on the body, so the drawing's own pointer handling never sees it.
 */
export function LayerPopover({ state, hover, anchor, onBack, onClose, onPickSong, onOpenPlaylist }: Props) {
  const pinned = state.week !== null
  const level = state.song !== null ? 2 : pinned ? 1 : 0
  const current: View | null =
    state.week !== null
      ? state.song !== null
        ? { kind: 'song', week: state.week, id: state.song }
        : { kind: 'week', week: state.week }
      : hover
        ? hover.kind === 'note'
          ? { kind: 'card', week: hover.week, id: hover.id }
          : { kind: 'day', week: hover.week }
        : null
  const currentKey = viewKey(current)

  // The views kept mounted: the current one, and the ones still fading out. Adjusted while rendering, when the view changes.
  const [layers, setLayers] = useState<Stacked<View>[]>([])
  const [seen, setSeen] = useState('')
  const [fromSurface, setFromSurface] = useState(false) // a view was already showing when the current one arrived
  if (currentKey !== seen) {
    setSeen(currentKey)
    setFromSurface(layers.length > 0)
    setLayers((old) => pushView(old, current))
  }
  useEffect(() => {
    if (!layers.some((layer) => layer.leaving)) return
    const timer = window.setTimeout(() => setLayers((old) => settle(old)), LEAVE_MS)
    return () => window.clearTimeout(timer)
  }, [layers])

  let newest: Stacked<View> | undefined
  for (const layer of layers) if (!layer.leaving) newest = layer
  const newestKey = newest?.key
  const newestKind = newest?.view.kind
  // Cards give way to cards without morphing: moving along the notes (or from line to line) snaps from one to the next.
  const hoverKind = (kind: string | undefined) => kind === 'card' || kind === 'day'
  const snap = hoverKind(newestKind) && layers.every((layer) => hoverKind(layer.view.kind))

  // The surface's size follows the newest view's content (measured), and its position follows the note or the click.
  const [size, setSize] = useState<{ w: number; h: number } | null>(null)
  const observer = useRef<ResizeObserver | null>(null)
  const measure = useCallback((el: HTMLDivElement | null) => {
    observer.current?.disconnect()
    if (!el) return
    const read = () => {
      const w = Math.ceil(el.offsetWidth)
      const h = Math.ceil(el.offsetHeight)
      setSize((old) => (old && old.w === w && old.h === h ? old : { w, h }))
    }
    read()
    observer.current = new ResizeObserver(read)
    observer.current.observe(el)
  }, [])
  useEffect(() => () => observer.current?.disconnect(), [])

  // Where the surface goes. Worked out while rendering, whenever one of its inputs changes: beside the note for a card,
  // where it stands (kept on screen) when it grows or shrinks, beside the click when a popover starts from nothing.
  const [placed, setPlaced] = useState({ key: '', left: 0, top: 0, count: 0 })
  const placeKey = `${newestKey}|${size?.w}|${size?.h}|${hover?.kind}|${hover?.week}|${hover?.x}|${hover?.y}|${anchor.x}|${anchor.y}`
  if (newestKey !== undefined && size && placed.key !== placeKey) {
    const width = size.w + 2 // the surface's 1px border
    const height = size.h + 2
    const viewport = { viewportWidth: window.innerWidth, viewportHeight: window.innerHeight }
    let next: { left: number; top: number }
    if (newestKind === 'day' && hover) {
      next = placeAbove({ x: hover.x, y: hover.y, width, height, ...viewport })
    } else if (newestKind === 'card' && hover) {
      next = clampTip({ px: hover.x, py: hover.y, width: viewport.viewportWidth, height: viewport.viewportHeight, tipWidth: width, tipHeight: height })
    } else if (fromSurface) {
      next = keepInside({ left: placed.left, top: placed.top, width, height, ...viewport })
    } else {
      next = placeBeside({ x: anchor.x, y: anchor.y, width, height, ...viewport })
    }
    setPlaced({ key: placeKey, ...next, count: placed.count + 1 })
  }
  const pos = placed

  const ref = useRef<HTMLDivElement>(null)

  // Remember what had focus when it pinned, and give it back when it closes.
  useEffect(() => {
    if (!pinned) return
    const before = document.activeElement as HTMLElement | null
    return () => before?.focus?.({ preventScroll: true })
  }, [pinned])

  // Focus moves in whenever what is pinned changes (a clicked row would otherwise unmount under the focus). The surface is
  // hidden until it is first measured, and a hidden element cannot take focus, so the first one waits for that.
  const measured = size !== null
  useEffect(() => {
    if (pinned && measured) ref.current?.focus({ preventScroll: true })
  }, [pinned, measured, state.week, state.song])

  // Escape steps back; a press outside closes.
  useEffect(() => {
    if (!pinned) return
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (!shouldHandleEsc({ key: event.key, isComposing: event.isComposing, defaultPrevented: event.defaultPrevented, level })) return
      event.preventDefault()
      onBack()
    }
    const onPointerDown = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) onClose()
    }
    window.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointerDown)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointerDown)
    }
  }, [pinned, level, onBack, onClose])

  if (layers.length === 0) return null

  // Keep Tab inside the pinned popover.
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Tab' || !ref.current) return
    const focusable = Array.from(ref.current.querySelectorAll<HTMLElement>('[data-view]:not([inert]) button'))
    if (focusable.length === 0) {
      event.preventDefault()
      return
    }
    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    const active = document.activeElement
    if (event.shiftKey && (active === first || active === ref.current)) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && active === last) {
      event.preventDefault()
      first.focus()
    }
  }

  const heading = newest?.view.kind === 'week' ? `Week of ${withYear(ACTIVITY_WEEKS[newest.view.week].start)}` : 'Song'
  return createPortal(
    <div
      ref={ref}
      role={pinned ? 'dialog' : undefined}
      aria-label={pinned ? heading : undefined}
      aria-hidden={pinned ? undefined : true}
      tabIndex={pinned ? -1 : undefined}
      className="layer-surface"
      data-kind={newestKind === 'card' || newestKind === 'day' ? newestKind : 'pinned'}
      data-closing={newest ? undefined : ''}
      data-morph={layers.length > 1 && !snap ? '' : undefined}
      data-snap={layers.length > 1 && snap ? '' : undefined}
      // The first placement jumps to the right place; only moves after it glide.
      data-ready={placed.count > 1 ? '' : undefined}
      // Hidden until measured, so it never shows at the corner before it is placed.
      style={{ left: pos.left, top: pos.top, width: size?.w, height: size?.h, visibility: size ? undefined : 'hidden' }}
      onKeyDown={onKeyDown}
    >
      {layers.map((layer) => (
        <div
          key={layer.key}
          ref={layer.key === newestKey ? measure : undefined}
          className="layer-body"
          data-view={layer.view.kind}
          data-leaving={layer.leaving ? '' : undefined}
          inert={layer.leaving}
        >
          <Body
            view={layer.view}
            day={hover?.kind === 'day' ? hover.day : null}
            onBack={onBack}
            onClose={onClose}
            onPickSong={onPickSong}
            onOpenPlaylist={onOpenPlaylist}
          />
        </div>
      ))}
    </div>,
    document.body,
  )
}
