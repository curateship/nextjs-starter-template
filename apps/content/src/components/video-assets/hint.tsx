import * as React from "react"

import { DisabledReason } from "@/components/ui/disabled-reason"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

/**
 * The shared tooltip on one icon button, in place of a `title`. Greyed out, it
 * shows `disabledReason` instead, or nothing when there is no reason to give.
 * `keys` is the key that does the same, shown fainter after the words, such as
 * "⌘Z" (the video editor's keys, editor-keys.md).
 *
 * `disabled` must be the same condition the button itself is given.
 */
export function Hint({
  label,
  keys,
  disabled = false,
  disabledReason,
  children,
}: {
  label: React.ReactNode
  keys?: string
  disabled?: boolean
  disabledReason?: React.ReactNode
  children: React.ReactElement
}) {
  if (disabled) {
    return disabledReason ? (
      <DisabledReason disabled reason={disabledReason}>
        {children}
      </DisabledReason>
    ) : (
      children
    )
  }
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent>
        {label}
        {keys ? <kbd data-slot="kbd" className="font-sans opacity-60">{keys}</kbd> : null}
      </TooltipContent>
    </Tooltip>
  )
}
