import * as React from "react"

/** How long a Copy button reads "Copied" once a copy worked. */
const COPIED_MS = 1500

/**
 * A Copy button says "Copied" for a moment once the words are on the
 * clipboard (Polish/10 Part 6), as Research's Copy shows a tick
 * (`viral/analysis-cards.tsx`). Call `flash` after a copy that worked.
 */
export function useCopiedFlash() {
  const [copied, setCopied] = React.useState(false)
  const timer = React.useRef<number | undefined>(undefined)
  React.useEffect(() => () => window.clearTimeout(timer.current), [])
  const flash = React.useCallback(() => {
    window.clearTimeout(timer.current)
    setCopied(true)
    timer.current = window.setTimeout(() => setCopied(false), COPIED_MS)
  }, [])
  return { copied, flash }
}
