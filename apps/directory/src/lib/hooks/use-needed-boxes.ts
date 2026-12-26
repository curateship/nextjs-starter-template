import * as React from "react"

/**
 * The boxes a New … window can't be made without (task polish/38, Part 16).
 * `missing` holds what is wrong with each now, by the box's id, from the top
 * of the window down. Nothing is marked until Create is clicked; then every
 * wrong box is, and the cursor goes to the first.
 */
export function useNeededBoxes(missing: Record<string, string | undefined>) {
  const [tried, setTried] = React.useState(false)
  const words = (id: string) => (tried ? missing[id] : undefined)
  return {
    /** What goes under a box, or undefined while there is nothing to say. */
    words,
    /** The props that mark a box. */
    mark: (id: string) => ({
      "aria-invalid": Boolean(words(id)),
      "aria-describedby": words(id) ? `${id}-problem` : undefined,
    }),
    /** Create was clicked: true when a box is wrong, with the cursor now in the first. */
    refused: () => {
      const first = Object.keys(missing).find((id) => missing[id])
      setTried(Boolean(first))
      if (first) document.getElementById(first)?.focus()
      return Boolean(first)
    },
    /** Each opening starts with nothing marked. */
    startAgain: () => setTried(false),
  }
}
