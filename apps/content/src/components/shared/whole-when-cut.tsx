import * as React from "react"

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

/**
 * Words on one line or two, which say the whole of themselves when they are cut
 * and pointed at. The child is the element that cuts them, or holds the one that
 * does, marked `data-cut-words`. It takes its own ref.
 */
export function WholeWhenCut({ full, children }: { full: string; children: React.ReactElement }) {
  const [open, setOpen] = React.useState(false)
  const ref = React.useRef<HTMLButtonElement>(null)
  const cut = () => {
    const words = ref.current?.querySelector<HTMLElement>("[data-cut-words]") ?? ref.current
    // innerText leaves out what the panel's width has hidden, such as a time.
    return words !== null && (words.scrollWidth > words.clientWidth || words.scrollHeight > words.clientHeight + 1 || words.innerText !== full)
  }
  return (
    <Tooltip open={open} onOpenChange={(next) => setOpen(next && cut())}>
      <TooltipTrigger ref={ref} asChild>
        {children}
      </TooltipTrigger>
      <TooltipContent className="wrap-anywhere">{full}</TooltipContent>
    </Tooltip>
  )
}
