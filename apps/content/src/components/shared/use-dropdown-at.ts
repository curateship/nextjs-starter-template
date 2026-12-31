import * as React from "react"

/** What the view on screen tells the dropdown around it. */
export type ShownView = {
  /** Something typed or sending would be lost by closing now. */
  holdsOpen: boolean
  /** What Escape does. */
  leave: () => void
}

/** How a view inside a dropdown tells the dropdown about itself. */
export const ShownViewContext =
  React.createContext<React.RefObject<ShownView | null> | null>(null)

/** What a dropdown hangs from: the button clicked, or a point on the screen. */
export type DropdownSpot = Element | { x: number; y: number }

/** One opening of a `DropdownAt`: what it is for and where it hangs. */
type ShownAt<T> = {
  what: T
  spot: DropdownSpot
  /** Counts openings, so each one starts fresh. */
  nth: number
  /**
   * Closes this opening and no later one. A click on another row's button
   * opens the next dropdown first, and only then tells the old one that the
   * click was outside it.
   */
  close: () => void
}

export function useDropdownAt<T>() {
  const [shown, setShown] = React.useState<ShownAt<T> | null>(null)
  const viewRef = React.useRef<ShownView | null>(null)
  const nthRef = React.useRef(0)
  const show = React.useCallback((what: T, spot: DropdownSpot) => {
    // Another row's button must not throw away what is typed for this one.
    if (viewRef.current?.holdsOpen) return
    const nth = (nthRef.current += 1)
    const close = () =>
      setShown((now) => (now?.nth === nth ? null : now))
    setShown({ what, spot, nth, close })
  }, [])
  return { shown, show, viewRef }
}
