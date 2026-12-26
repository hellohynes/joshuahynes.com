import { useCallback, useLayoutEffect, useState } from 'react'
import { ActivityDrawing } from '../components/ActivityDrawing'
import { PageFrame } from '../components/PageFrame'
import { PlaylistPanel } from '../components/PlaylistPanel'
import { RotatingHeadline } from '../components/RotatingHeadline'
import { SiteFooter } from '../components/SiteFooter'
import { SiteHeader } from '../components/SiteHeader'
import { ACTIVITY_WEEKS } from '../data/activity.ts'
import { site } from '../content/site.ts'
import { scrollScreens, VISIBLE_ROWS } from '../lib/plot.ts'
import { useReducedMotion } from '../lib/useReducedMotion.ts'

// The page is a screen plus the room to scroll up through the older weeks; it opens scrolled to the bottom (the newest weeks).
const PAGE_SCREENS = scrollScreens(ACTIVITY_WEEKS.length, VISIBLE_ROWS)

export function Home() {
  const [paused, setPaused] = useState(false)
  const reducedMotion = useReducedMotion()
  // The yearly playlist panel: opening it pushes the page over. `shownYear` outlasts it so the panel keeps its content while it
  // slides out. `pick` asks the drawing to take you to a song, `n` making the same song twice a new request.
  const [playlistYear, setPlaylistYear] = useState<string | null>(null)
  const [shownYear, setShownYear] = useState('')
  const [pick, setPick] = useState<{ week: number; id: string; n: number; closesPanel: boolean } | null>(null)
  const openPlaylist = useCallback((year: string) => {
    setShownYear(year)
    setPlaylistYear(year)
  }, [])
  const closePlaylist = useCallback(() => setPlaylistYear(null), [])
  // On a phone the panel covers the page, so it closes to show the song's card.
  const pickSong = useCallback((week: number, id: string) => {
    const closesPanel = matchMedia('(max-width: 40rem)').matches
    if (closesPanel) setPlaylistYear(null)
    setPick((old) => ({ week, id, n: (old?.n ?? 0) + 1, closesPanel }))
  }, [])
  // The page opens at the bottom (the newest weeks) and stays there through a resize: the scroll range follows the window's
  // height, so a window that grows would otherwise be left scrolled up. The browser's own scroll restoration is turned off
  // for this page, since it would put a reload wherever it was left.
  useLayoutEffect(() => {
    history.scrollRestoration = 'manual'
    const toBottom = () => window.scrollTo(0, document.documentElement.scrollHeight)
    const nearBottom = () => document.documentElement.scrollHeight - window.innerHeight - window.scrollY < 4
    let atBottom = true
    toBottom()
    const onScroll = () => {
      atBottom = nearBottom()
    }
    const onResize = () => {
      if (atBottom) toBottom()
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onResize)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onResize)
      // Not the value found on mount: a reload keeps 'manual', which would then stick to the other pages.
      history.scrollRestoration = 'auto'
    }
  }, [])

  return (
    // The screen stays pinned while the page scrolls under it: the header, headline and footer do not move, the lines do.
    <div style={{ height: `${PAGE_SCREENS * 100}dvh` }}>
      <PlaylistPanel
        year={playlistYear}
        shownYear={shownYear}
        onClose={closePlaylist}
        onPickSong={pickSong}
      />
      <div className="home-stage sticky top-0 h-dvh" data-pushed={playlistYear !== null ? '' : undefined}>
        <PageFrame>
          <SiteHeader section="home" />
          <main id="main" tabIndex={-1} className="flex flex-1 flex-col justify-center py-12">
            {site.showHeadline ? (
              <RotatingHeadline paused={paused} />
            ) : (
              <h1 className="sr-only">{`${site.headline.first} ${site.headline.verbs[0]} ${site.headline.rest}`}</h1>
            )}
          </main>
          <SiteFooter>
            {/* Nothing moves under reduced motion, so there is nothing to pause. */}
            {!reducedMotion && (
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                className="cursor-pointer py-1 text-[15px] leading-[1.2] tracking-[-0.3px] text-ink underline-offset-4 hover:underline"
              >
                {paused ? 'Resume motion' : 'Pause motion'}
              </button>
            )}
          </SiteFooter>
          <ActivityDrawing paused={paused} onOpenPlaylist={openPlaylist} pick={pick} />
        </PageFrame>
      </div>
    </div>
  )
}
