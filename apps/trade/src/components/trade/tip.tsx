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
