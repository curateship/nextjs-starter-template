import type * as React from "react"

import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

/** An icon button. `tip` shows on hover, and only says what the button's name doesn't (Tyler, 1 Jan 2027, pick 10). */
export function IconButton({ label, tip, ...props }: { label: string; tip?: string } & React.ComponentProps<typeof Button>) {
  const button = <Button type="button" variant="ghost" size="icon" aria-label={label} {...props} />
  if (!tip) return button
  return (
    <Tooltip>
      <TooltipTrigger asChild>{button}</TooltipTrigger>
      <TooltipContent>{tip}</TooltipContent>
    </Tooltip>
  )
}
