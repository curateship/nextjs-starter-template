import * as React from "react"

import { Button } from "@/components/ui/button"

/**
 * How many rows a long list draws, and the "Show more" under it, for the lists that had a pager before they
 * became `CrmTable`s like every other list in Content (Tyler, 1 Dec 2026: "why not make all the tables share
 * the same styling?"). A `CrmTable` scrolls and has no pager; its `after` slot is where "Show more" goes. The
 * count starts again when what the list holds changes, as a page did.
 */
export function useShowMore(total: number, step: number, resetKey: unknown) {
  const [count, setCount] = React.useState(step)
  const [key, setKey] = React.useState(resetKey)
  if (key !== resetKey) {
    setKey(resetKey)
    setCount(step)
  }
  const left = total - count
  return {
    count,
    after:
      left > 0 ? (
        <Button type="button" variant="ghost" size="sm" onClick={() => setCount((shown) => shown + step)}>
          Show {Math.min(step, left).toLocaleString()} more
        </Button>
      ) : null,
  }
}
