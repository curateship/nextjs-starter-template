import * as React from "react"

const exportWatchers = new Set<(videoId: string) => void>()

/**
 * Said after an export is started, stopped, tried again, deleted or finished,
 * so every list of the same video's exports reads again: the header's Export
 * button and the Exports panel each hold their own.
 */
export function exportsChanged(videoId: string) {
  for (const watcher of [...exportWatchers]) watcher(videoId)
}

/** Calls `onChange` each time this video's exports change anywhere on the page. */
export function useExportsChanged(videoId: string, onChange: () => void) {
  const latest = React.useRef(onChange)
  React.useEffect(() => {
    latest.current = onChange
  })
  React.useEffect(() => {
    const watcher = (changed: string) => {
      if (changed === videoId) latest.current()
    }
    exportWatchers.add(watcher)
    return () => {
      exportWatchers.delete(watcher)
    }
  }, [videoId])
}
