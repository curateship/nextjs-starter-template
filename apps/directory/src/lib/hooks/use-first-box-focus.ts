import * as React from "react"

/**
 * Starts a window in its first box when its form is read after it opens. Left
 * alone, the window starts on the only thing in it, Cancel, so Enter shuts it.
 *
 * The window itself holds the cursor until the form is `ready`, then the box
 * takes it, unless the person has moved it since. Spread the answer on the
 * `DialogContent`.
 */
export function useFirstBoxFocus(ready: boolean, boxId: string) {
  const content = React.useRef<HTMLDivElement>(null)
  React.useEffect(() => {
    if (ready && document.activeElement === content.current) document.getElementById(boxId)?.focus()
  }, [ready, boxId])
  return {
    ref: content,
    onOpenAutoFocus: (event: Event) => {
      event.preventDefault()
      const box = document.getElementById(boxId) ?? content.current
      box?.focus()
    },
  }
}
