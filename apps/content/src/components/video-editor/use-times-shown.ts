import * as React from "react"

/**
 * How many times a tool kept drawn behind the Tools list has come back on
 * screen, as a key for its rows of tabs.
 *
 * Tighten and Another language stay drawn, hidden, while the list shows, so a
 * run is never lost (tools-panel.md). The tabs' raised pill measures its tab
 * while hidden as 0 by 0, and on the way back it grew from the corner into
 * place over 300ms, which read as the tool reloading (Tyler, 8 Dec 2026: "the
 * tab has a weird reload animation"). Keyed by this, the tabs are drawn afresh
 * each time the tool shows, and a fresh pill lands in place without sliding
 * (use-sliding-pill.ts). The tabs' choices are held by the tool, not the rows,
 * so nothing picked is lost.
 */
export function useTimesShown(shown: boolean) {
  const [times, setTimes] = React.useState(0)
  const [was, setWas] = React.useState(shown)
  if (shown !== was) {
    setWas(shown)
    if (shown) setTimes((count) => count + 1)
  }
  return times
}
