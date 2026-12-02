import * as React from "react"

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

/**
 * A header button whose words go on a phone (a header under 36rem), leaving
 * its icon, as a narrow dashboard header's buttons do. The header names
 * itself `@container/stage`; both editors' headers do (polish batch 15). While the words are
 * hidden they are still read out, and pointing at the icon shows them.
 */
export function IconOnPhone({ words, children }: { words: string; children: (words: React.ReactNode) => React.ReactElement }) {
  const wordsRef = React.useRef<HTMLSpanElement>(null)
  const [tipOpen, setTipOpen] = React.useState(false)
  // Hidden words are 1px wide (`sr-only`); words showing are wider.
  const hidden = () => (wordsRef.current?.getBoundingClientRect().width ?? 0) <= 1
  return (
    <Tooltip open={tipOpen} onOpenChange={(next) => setTipOpen(next && hidden())}>
      <TooltipTrigger asChild>
        {children(
          <span ref={wordsRef} className="@max-xl/stage:sr-only">
            {words}
          </span>
        )}
      </TooltipTrigger>
      <TooltipContent>{words}</TooltipContent>
    </Tooltip>
  )
}
