import * as React from "react"

type MenuViews = {
  /** Where the open view is drawn, over the hidden tabs. */
  spot: HTMLElement | null
  /** The open view's id, or null while the tabs show. */
  shown: string | null
  show: (id: string | null) => void
  /** The row an address asked for, until that row is drawn and opens. */
  asked: string | null
  /** The row asked for has opened. */
  answered: () => void
}

/**
 * How a row in a ⋮ opens its view in the same box. Provided by `TabbedMenu`,
 * read by `menu-views.tsx`. In a file of its own: kept in either of those, an
 * edit to them made a second copy, and in a page left open the rows stopped
 * opening until it was loaded again.
 */
export const MenuViewsContext = React.createContext<MenuViews | null>(null)

/** Unfolds the `MenuBand` a row is in, for a row that opens by itself. */
export const OpenBandContext = React.createContext<(() => void) | null>(null)
