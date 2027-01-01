const listeners = new Set<() => void>()

/** Told when drawings were cleared from every market, so the open chart drops them too. */
export function onDrawingsCleared(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function drawingsCleared() {
  for (const listener of listeners) listener()
}
