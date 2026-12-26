// The stack of views a morphing surface keeps mounted: the one showing, and the ones still fading out. Pure: no DOM,
// React or Vite imports.

export type Stacked<V> = { key: number; view: V; leaving: boolean }

/** How many layers may be fading out at once: enough for a view to leave and a second to follow it a frame later. */
export const MAX_LEAVING = 2

/**
 * A new view arrives (or `null`, nothing should show): the layers showing start leaving, and the new view is added after
 * them. Only the latest `MAX_LEAVING` leaving layers are kept, so a quick sweep along the notes does not pile them up.
 * Keys count up and are never reused while a layer is still mounted.
 */
export function pushView<V>(layers: readonly Stacked<V>[], view: V | null): Stacked<V>[] {
  const next = layers.reduce((most, layer) => Math.max(most, layer.key), 0) + 1
  const leaving = layers.map((layer) => ({ ...layer, leaving: true })).slice(-MAX_LEAVING)
  return view === null ? leaving : [...leaving, { key: next, view, leaving: false }]
}

/** The leaving layers have finished fading out: drop them. */
export function settle<V>(layers: readonly Stacked<V>[]): Stacked<V>[] {
  return layers.filter((layer) => !layer.leaving)
}
