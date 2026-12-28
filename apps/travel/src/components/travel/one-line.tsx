import * as React from "react"

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

/**
 * Words that stay on one line, so every line of an open card's details is as tall as the next (task "Misc 2"; Tyler,
 * 28 Dec 2026: "the spacing between items all must be equal"). Cut short, they end in "…" and show whole in a small
 * box while pointed at.
 */
export function OneLine({ children }: { children: React.ReactNode }) {
  const line = React.useRef<HTMLSpanElement>(null)
  const [open, setOpen] = React.useState(false)
  return (
    <Tooltip open={open} onOpenChange={(next) => setOpen(next && line.current !== null && line.current.scrollWidth > line.current.clientWidth)}>
      <TooltipTrigger asChild>
        <span ref={line} className="block min-w-0 truncate">
          {children}
        </span>
      </TooltipTrigger>
      <TooltipContent className="block max-w-64">{children}</TooltipContent>
    </Tooltip>
  )
}
