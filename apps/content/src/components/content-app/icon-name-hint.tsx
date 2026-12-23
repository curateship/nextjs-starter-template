import * as React from "react"

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

/**
 * Names a header button on hover while a narrow panel has dropped its words
 * and left the icon alone (Polish/19 Part 27). With its words showing the
 * button gets no hover name, which would only repeat them. The words are
 * dropped by the panel's own width (`@max-3xl:sr-only`), which a tooltip drawn
 * elsewhere on the page cannot ask about, so the button is measured instead.
 *
 * The child is the button, holding its icon and one `span` of words.
 */
export function IconNameHint({ label, children }: { label: string; children: React.ReactElement }) {
  const trigger = React.useRef<HTMLButtonElement>(null)
  const [open, setOpen] = React.useState(false)
  return (
    <Tooltip
      open={open}
      onOpenChange={(next) => {
        const words = trigger.current?.querySelector("span")
        // `sr-only` leaves a box one pixel wide.
        setOpen(next && (!words || words.offsetWidth <= 1))
      }}
    >
      <TooltipTrigger asChild ref={trigger}>
        {children}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}
