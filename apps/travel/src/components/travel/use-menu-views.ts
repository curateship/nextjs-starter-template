import * as React from "react"

/**
 * Which view of a menu shows: its own rows when null, or one that a row
 * stepped into (`menu-view.tsx`). Going back puts the keyboard on the row it
 * was opened from. `start` is for the menu opening, always on its rows.
 */
export function useMenuViews<View extends string>() {
  const [view, setView] = React.useState<View | null>(null)
  const cameFrom = React.useRef<View | null>(null)
  React.useEffect(() => {
    const from = cameFrom.current
    cameFrom.current = view
    if (view === null && from) document.querySelector<HTMLElement>(`[data-menu-step="${from}"] button`)?.focus()
  }, [view])
  const start = () => {
    cameFrom.current = null
    setView(null)
  }
  return { view, setView, start }
}
