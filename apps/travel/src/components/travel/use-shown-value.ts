import * as React from "react"

/**
 * A value that shows its change on the click and takes no second click until
 * the save lands, so a double-click can't undo it. A refused save puts it back
 * (Travel polish 5, parts 1 and 24). `save` resolves once the save and the
 * reload are in, and says why itself when it fails.
 */
export function useShownValue<T>(saved: T, save: ((next: T) => Promise<unknown>) | undefined) {
  const [shown, setShown] = React.useState<{ value: T } | null>(null)
  return {
    value: shown ? shown.value : saved,
    saving: shown !== null,
    set: (next: T) => {
      if (shown || !save) return
      setShown({ value: next })
      // A transition, like the router's own, so the old value never flashes before the reload is drawn.
      void save(next).finally(() => React.startTransition(() => setShown(null)))
    },
  }
}
