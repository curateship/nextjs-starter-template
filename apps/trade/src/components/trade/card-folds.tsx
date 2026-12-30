import * as React from "react"

import {
  getCardFoldsErrorMessage,
  loadRememberedFolds,
  saveRememberedFolds,
} from "@/lib/api/trade/card-folds"
import { showErrorToast } from "@/lib/toast/error-toast"
import { FoldContext } from "@/components/trade/card-folds-store"
import type { CardFolds } from "@/lib/trade/card-folds"

/** How long a window must sit still before its folds are written down. */
const SETTLE_MS = 800

/** Every card folded or opened since this tab was loaded, on any screen. */
let foldedInThisTab: CardFolds = {}

/**
 * Remembers which settings cards were left folded, for every `OptionCard`
 * underneath it.
 *
 * A context rather than props because the alternative is threading the same
 * two arguments through every card on every window, which is the sort of thing
 * that is right five times and forgotten the sixth.
 *
 * The answer arrives as `initial`, read in the route's loader with everything
 * else the page needs. Fetching it when a window opens would be too late: the
 * cards would draw open, and a moment later fold themselves in front of you.
 *
 * Saving waits for the window to sit still, because folding three cards in a
 * row is three writes to a database a long way off. Nothing on screen waits
 * for the write: the card has already moved, so a write that fails costs the
 * memory and nothing else — and it is never undone, because putting a card
 * back a second after somebody folded it is worse than forgetting it by the
 * next reload. The toast says which of the two happened.
 */
export function CardFolds({
  initial,
  children,
}: {
  /** Null while the account's folds are still being read. */
  initial: CardFolds | null
  children: React.ReactNode
}) {
  // What was folded on another screen since the page was read is newer than
  // the page's own copy, and a save sends the whole list.
  const [changed, setChanged] = React.useState(foldedInThisTab)
  const initialRef = React.useRef(initial)
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  const waitingRef = React.useRef(false)

  const write = React.useCallback(() => {
    // Without the account's own list a save would wipe the folds it holds.
    if (!initialRef.current) return
    waitingRef.current = false
    saveRememberedFolds({ ...initialRef.current, ...foldedInThisTab }).catch(
      (error: unknown) => {
        showErrorToast(getCardFoldsErrorMessage(error))
      }
    )
  }, [])

  React.useEffect(() => {
    initialRef.current = initial
    if (initial && waitingRef.current && !timerRef.current) write()
  }, [initial, write])

  // Closing the window with a fold still waiting out its pause would throw it
  // away, and the last thing somebody did is the thing they expect back.
  React.useEffect(() => {
    return () => {
      if (!timerRef.current) return
      clearTimeout(timerRef.current)
      timerRef.current = null
      write()
    }
  }, [write])

  const setFold = React.useCallback(
    (id: string, open: boolean) => {
      foldedInThisTab = { ...foldedInThisTab, [id]: open }
      waitingRef.current = true
      setChanged(foldedInThisTab)
      if (timerRef.current) clearTimeout(timerRef.current)
      timerRef.current = setTimeout(() => {
        timerRef.current = null
        write()
      }, SETTLE_MS)
    },
    [write]
  )

  const store = React.useMemo(
    () => ({ folds: { ...initial, ...changed }, setFold }),
    [initial, changed, setFold]
  )

  return <FoldContext.Provider value={store}>{children}</FoldContext.Provider>
}

/**
 * The same, for a page whose loader does not read the folds. They are read as
 * the page opens, long before anybody has opened a dropdown on it. A card on
 * the page itself folds once when the answer comes.
 */
export function PageCardFolds({ children }: { children: React.ReactNode }) {
  const [initial, setInitial] = React.useState<CardFolds | null>(null)
  React.useEffect(() => {
    let stopped = false
    loadRememberedFolds()
      .then(({ folds }) => {
        if (!stopped) setInitial(folds)
      })
      // Costs the memory and nothing else: the cards open as they start.
      .catch(() => undefined)
    return () => {
      stopped = true
    }
  }, [])
  return <CardFolds initial={initial}>{children}</CardFolds>
}
