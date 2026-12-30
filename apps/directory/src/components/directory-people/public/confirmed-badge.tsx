import { BadgeCheckIcon } from "lucide-react"

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

/**
 * The tick on somebody who claimed their own page (task people/01, Part 50).
 * On a card it is the icon alone, read out as "Confirmed". On the page the
 * word stands beside it. Both have the sentence behind them, and on a card the
 * icon sits above the link that covers it, so a pointer can reach it.
 */
export function ConfirmedBadge({ words = false }: { words?: boolean }) {
  if (!words) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="relative z-10">
            <BadgeCheckIcon aria-hidden="true" className="inline size-4 shrink-0 align-[-0.125em] text-blue-700 dark:text-blue-400" />
            <span className="sr-only">Confirmed</span>
          </span>
        </TooltipTrigger>
        <TooltipContent>Confirmed. This person looks after their own page.</TooltipContent>
      </Tooltip>
    )
  }
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-700 dark:text-blue-400">
          <BadgeCheckIcon aria-hidden="true" className="size-4 shrink-0" />
          Confirmed
        </span>
      </TooltipTrigger>
      <TooltipContent>This person looks after their own page.</TooltipContent>
    </Tooltip>
  )
}
