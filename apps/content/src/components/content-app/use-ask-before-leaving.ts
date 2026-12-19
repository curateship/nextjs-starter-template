import * as React from "react"

/**
 * Has the browser ask before the tab closes or reloads while `waiting` says
 * something typed is not saved yet (editor-keys.md, "Leaving with a change
 * unsaved"). It is asked at that moment, so it may read refs.
 */
export function useAskBeforeLeaving(waiting: () => boolean) {
  const waitingRef = React.useRef(waiting)
  React.useEffect(() => {
    waitingRef.current = waiting
  })
  React.useEffect(() => {
    function warn(event: BeforeUnloadEvent) {
      if (waitingRef.current()) event.preventDefault()
    }
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [])
}
