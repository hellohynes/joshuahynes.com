import { useEffect, useRef } from 'react'
import { ACTIVITY_WEEKS } from '../data/activity.ts'
import { MARKERS } from '../data/layers/markers.ts'
import { playlistHeading, playlistTracks } from '../lib/playlist.ts'
import { Close, SongRow } from './LayerPopover'

type Props = {
  /** The playlist's year, or null when the panel is closed. The last year stays on screen while it slides out. */
  year: string | null
  shownYear: string
  onClose: () => void
  onPickSong: (week: number, id: string) => void
}

const ALL = MARKERS.flat()

/**
 * The yearly playlist, in a panel down the right-hand side. Opening it pushes the page over (the stage in `Home` slides
 * left by the panel's width); a row takes you to that song on its ridge. Esc or the close button shuts it and puts focus
 * back where it was; while a popover is open Esc belongs to the popover.
 */
export function PlaylistPanel({ year, shownYear, onClose, onPickSong }: Props) {
  const open = year !== null
  const ref = useRef<HTMLElement>(null)

  useEffect(() => {
    if (!open) return
    const before = document.activeElement as HTMLElement | null
    ref.current?.focus({ preventScroll: true })
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.isComposing || event.defaultPrevented) return
      if (document.querySelector('.layer-surface[role="dialog"]')) return
      event.preventDefault()
      onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      const back = before?.isConnected ? before : document.getElementById('main')
      back?.focus?.({ preventScroll: true })
    }
  }, [open, onClose])

  const tracks = playlistTracks(ALL, shownYear)
  const { title, detail } = playlistHeading(shownYear, tracks.length, ACTIVITY_WEEKS[0].start)
  return (
    <aside
      ref={ref}
      className="playlist-panel"
      data-open={open ? '' : undefined}
      aria-label={title}
      aria-hidden={open ? undefined : true}
      inert={!open}
      tabIndex={-1}
    >
      <div className="playlist-header">
        <div>
          <h2>{title}</h2>
          <p>{detail}</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close playlist" className="layer-close">
          <Close />
        </button>
      </div>
      <ul className="playlist-list">
        {tracks.map(({ item, week }) => (
          <li key={item.id}>
            <SongRow item={item} onOpen={() => onPickSong(week, item.id)} />
          </li>
        ))}
      </ul>
    </aside>
  )
}
