// The layers drawn on the home ridges. Each layer is its own JSON file of { id, date, label, by? } items, built from
// its source by a script (songs: `pnpm layers`). To add a layer, add its JSON file and one entry here.
import { artistKey } from '../../lib/artist.ts'
import type { Layer } from '../../lib/layers.ts'
import songs from './songs.json'

export const LAYERS: readonly Layer[] = [
  {
    id: 'songs',
    label: 'Songs',
    items: songs,
    // Songs by the same primary artist belong to one thread.
    groupKey: (item) => (item.by ? artistKey(item.by) : null),
  },
]
