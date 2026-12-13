import * as React from "react"

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

/**
 * The shared shadcn tooltip round one element, for the hover hints that used
 * to be a native `title` (Ui-standards: "Every hover hint is the shared shadcn
 * Tooltip"). The child must take a ref, so a trigger such as
 * `PopoverTrigger asChild` goes inside, never round, this. With no label, or
 * `off`, the child is returned as it is.
 */
export function Hint({
  label,
  side,
  off = false,
  children,
}: {
  label: React.ReactNode
  side?: React.ComponentProps<typeof TooltipContent>["side"]
  off?: boolean
  children: React.ReactElement
}) {
  if (off || label === null || label === undefined || label === "")
    return children
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side={side}>{label}</TooltipContent>
    </Tooltip>
  )
}
