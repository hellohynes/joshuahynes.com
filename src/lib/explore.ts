// What the explorer shows, from what the visitor is doing. Pure: no DOM, React or Vite imports.

/**
 * The markers to draw: those of the hovered week and of the open week (once if they are the same week), and nothing
 * at rest. `markersByWeek[i]` are week `i`'s markers.
 */
export function visibleMarkers<T>(args: {
  hoverWeek: number | null
  openWeek: number | null
  markersByWeek: readonly (readonly T[])[]
}): T[] {
  const { hoverWeek, openWeek, markersByWeek } = args
  const weeks = [hoverWeek, openWeek].filter((week, i, all): week is number => week !== null && all.indexOf(week) === i)
  return weeks.flatMap((week) => markersByWeek[week] ?? [])
}

/** What is pinned open: a week's popover, and within it a song's card. Both null at rest. */
export type ExploreState = { week: number | null; song: string | null }
export const REST: ExploreState = { week: null, song: null }

export type ExploreAction =
  | { type: 'openWeek'; week: number }
  | { type: 'openSong'; week: number; song: string }
  | { type: 'back' }
  | { type: 'close' }

/**
 * Opening a week or a song replaces whatever was open. `back` steps up one level (the song's card, then the week,
 * then nothing) and returns the same state at rest, so an Escape at rest changes nothing.
 */
export function exploreReducer(state: ExploreState, action: ExploreAction): ExploreState {
  switch (action.type) {
    case 'openWeek':
      return { week: action.week, song: null }
    case 'openSong':
      return { week: action.week, song: action.song }
    case 'back':
      if (state.song !== null) return { week: state.week, song: null }
      return state.week !== null ? REST : state
    case 'close':
      return REST
  }
}

/**
 * Whether a click on the drawing opens something: not from a link, button or input, not when it ends a text selection,
 * not the second click of a double-click, and not until the drawing has finished drawing in.
 */
export function shouldOpen(args: { onInteractive: boolean; selectionCollapsed: boolean; detail: number; drawnIn: boolean }): boolean {
  return !args.onInteractive && args.selectionCollapsed && args.detail <= 1 && args.drawnIn
}

/**
 * Whether the page has moved from where it was last known to rest (both in px from the bottom). The drawing's own scrolls
 * record where they end, so only someone scrolling moves it away. Under a pixel is rounding.
 */
export function scrolledAway(restsAt: number, at: number): boolean {
  return Math.abs(at - restsAt) >= 1
}

/** Whether Escape steps back: only when something is open, and not for an IME composition or a key already handled. */
export function shouldHandleEsc(args: { key: string; isComposing: boolean; defaultPrevented: boolean; level: number }): boolean {
  return args.key === 'Escape' && !args.isComposing && !args.defaultPrevented && args.level > 0
}
