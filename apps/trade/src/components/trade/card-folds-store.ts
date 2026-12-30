import * as React from "react"

import type { CardFolds } from "@/lib/trade/card-folds"

/**
 * Where the remembered folds live while a window is open.
 *
 * Split from the provider that fills it so each file exports one kind of
 * thing: a component there, a hook here. Nothing outside these two files ever
 * touches the context itself.
 */
export type FoldStore = {
  folds: CardFolds
  setFold: (id: string, open: boolean) => void
}

export const FoldContext = React.createContext<FoldStore | null>(null)

/**
 * How one card should be folded, and how to say it changed.
 *
 * Works with no provider above it, so an `OptionCard` dropped anywhere still
 * folds — it just forgets when the window closes.
 */
export function useCardFold(
  id: string,
  defaultOpen: boolean
): [boolean, (open: boolean) => void] {
  const store = React.useContext(FoldContext)
  // Only for a card with no provider above it.
  const [own, setOwn] = React.useState(defaultOpen)

  const set = React.useCallback(
    (open: boolean) => {
      setOwn(open)
      store?.setFold(id, open)
    },
    [id, store]
  )

  return [store ? (store.folds[id] ?? defaultOpen) : own, set]
}
