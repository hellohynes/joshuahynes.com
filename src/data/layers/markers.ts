// Every layer's items on their ridge week, shared by the drawing and the popover. Nothing here is drawn at rest.
import { type LayerMarker, markersByWeek } from '../../lib/layers.ts'
import { threadPartners } from '../../lib/threads.ts'
import { ACTIVITY_WEEKS } from '../activity.ts'
import { LAYERS } from './index.ts'

export const MARKERS = markersByWeek(
  LAYERS,
  ACTIVITY_WEEKS.map((week) => week.start),
)

/** A marker's thread key, from its layer's `groupKey` (null when the layer has none or the item has no key). */
export function threadKey(marker: LayerMarker): string | null {
  return LAYERS.find((layer) => layer.id === marker.layerId)?.groupKey?.(marker.item) ?? null
}

const PARTNERS = new Map<string, LayerMarker[]>()
/** The markers a song is threaded to (see `threadPartners`), remembered per song. */
export function partnersFor(songId: string): LayerMarker[] {
  let partners = PARTNERS.get(songId)
  if (!partners) {
    partners = threadPartners(songId, MARKERS, threadKey)
    PARTNERS.set(songId, partners)
  }
  return partners
}
