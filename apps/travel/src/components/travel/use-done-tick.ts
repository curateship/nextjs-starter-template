import * as React from "react"

/**
 * A Done tick that shows its new state at once and takes no second click until
 * the save lands, so a double-click can't undo it. A refused save puts it back
 * (Travel polish part 13; the List's since Travel polish 3, part 14).
 * `onPress` saves, and resolves once the save and the reload are in.
 */
export function useDoneTick(done: boolean, onPress: (() => Promise<unknown>) | undefined) {
  const [shown, setShown] = React.useState<boolean | null>(null)
  return {
    done: shown ?? done,
    saving: shown !== null,
    press: () => {
      if (shown !== null || !onPress) return
      setShown(!done)
      void onPress().finally(() => setShown(null))
    },
  }
}
