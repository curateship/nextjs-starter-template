import * as React from "react"

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

/**
 * Words on a page with an explanation behind them. It shows on hover, on a
 * tap and on keyboard focus, which the browser's own `title` never did.
 */
export function Tip({
  tip,
  className,
  children,
}: {
  tip: React.ReactNode
  className?: string
  children: React.ReactNode
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span tabIndex={0} className={cn("rounded-sm", focusRing, className)}>
          {children}
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-72">{tip}</TooltipContent>
    </Tooltip>
  )
}

const inner = (event: React.SyntheticEvent) =>
  (event.target as Element).closest('[data-tip], [data-slot="tooltip-trigger"]') !== event.currentTarget

/**
 * The app's tooltip on an element that is already there, in place of the
 * browser's own `title`. With nothing to say it is the element alone. A piece
 * inside it with a tooltip of its own shows only its own.
 */
export function WithTip({
  tip,
  delay,
  children,
}: {
  tip: React.ReactNode
  /** Milliseconds before it shows, for what the mouse crosses all day, such as the chart's lines. */
  delay?: number
  children: React.ReactElement
}) {
  if (!tip) return children
  // Radix leaves an event alone once it is marked as dealt with.
  const own = (event: React.SyntheticEvent) => {
    if (inner(event)) event.preventDefault()
  }
  return (
    <Tooltip delayDuration={delay}>
      <TooltipTrigger asChild data-tip="" onPointerMove={own} onFocus={own}>
        {children}
      </TooltipTrigger>
      <TooltipContent className="max-w-72">{tip}</TooltipContent>
    </Tooltip>
  )
}

/** How long a line on the chart is pointed at before it explains itself. */
export const CHART_TIP_DELAY = 500

/** Words that may be cut short, which say the whole of themselves when they are. */
export function CutText({
  full,
  always = false,
  shortened = false,
  className,
  children,
}: {
  full: string
  /** The words drawn are a shorter form, so the whole always has something to add. */
  always?: boolean
  /** The panel's width picks how much of the words to draw, so the whole shows whenever they are not all there. */
  shortened?: boolean
  className?: string
  children: React.ReactNode
}) {
  const [open, setOpen] = React.useState(false)
  const ref = React.useRef<HTMLSpanElement>(null)
  const cut = () => {
    const words = ref.current
    if (shortened && words !== null && words.innerText !== full) return true
    return always || (words !== null && (words.scrollWidth > words.clientWidth || words.scrollHeight > words.clientHeight + 1))
  }
  return (
    <Tooltip open={open} onOpenChange={(next) => setOpen(next && cut())}>
      <TooltipTrigger asChild data-tip="">
        <span ref={ref} className={className}>
          {children}
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-72">{full}</TooltipContent>
    </Tooltip>
  )
}
