import * as React from "react"

/**
 * When a form says what is wrong with a box: once it was left, and for every
 * box once Send was clicked (`workspace/docs/public-forms.md`). The three
 * forms on a property's page each hold one.
 */
export function useLeftBoxes<Box extends string>() {
  const [tried, setTried] = React.useState(false)
  const [left, setLeft] = React.useState<ReadonlySet<Box>>(new Set())
  return {
    leave: (box: Box) => setLeft((was) => (was.has(box) ? was : new Set(was).add(box))),
    /** Send was clicked, so every box counts. */
    checkAll: () => setTried(true),
    /** A window that closes starts afresh the next time. */
    startAgain: () => {
      setTried(false)
      setLeft(new Set())
    },
    /**
     * The problems to show now, out of all there are, and what the server
     * said about a box. A box the server has nothing on is left out, so an
     * empty answer never hides the form's own.
     */
    shown: (problems: Partial<Record<Box, string>>, refused: Partial<Record<Box, string>> = {}) =>
      Object.fromEntries([
        ...Object.entries(problems).filter(([box]) => tried || left.has(box as Box)),
        ...Object.entries(refused).filter(([, words]) => words),
      ]) as Partial<Record<Box, string>>,
  }
}
