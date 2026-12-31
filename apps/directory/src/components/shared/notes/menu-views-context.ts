import * as React from "react"

type MenuViews = {
  /** Where the open view is drawn, over the hidden tabs. */
  spot: HTMLElement | null
  /** The open view's id, or null while the tabs show. */
  shown: string | null
  show: (id: string | null) => void
}

/**
 * How a row in a ⋮ opens its view in the same box. Provided by `TabbedMenu`,
 * read by `menu-views.tsx`. In a file of its own: kept in either of those, an
 * edit to them made a second copy, and in a page left open the rows stopped
 * opening until it was loaded again.
 */
export const MenuViewsContext = React.createContext<MenuViews | null>(null)
