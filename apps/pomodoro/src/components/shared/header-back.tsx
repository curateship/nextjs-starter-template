import { Link, type LinkProps } from "@tanstack/react-router"
import { ArrowLeftIcon, Loader2Icon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

/**
 * The way back at the start of a panel's header: out of one project to the
 * table of projects, out of one trader to the traders.
 *
 * One piece, because every app had drawn its own and each sat somewhere else.
 * The button is 32px and its arrow 16px, so the arrow is drawn 8px inside the
 * button. `-ml-1` pulls the button 4px out of the header's 20px padding, which
 * puts the arrow itself 24px from the panel's edge, where the words of the
 * table under it start (Tyler, 1 Jan 2027, of an arrow 4px right of them: "The
 * padding is wrong here"). `SidePanelCollapseButton` does the same for a side
 * panel's first icon.
 *
 * Give it somewhere to go (`to`, with its `params` and `search`) or something to do (`onClick`). What follows
 * it in the header needs no more than `gap-1`: the button's own 8px is already
 * between the arrow and the next thing.
 */
export function HeaderBack({
  label,
  hint,
  busy = false,
  onClick,
  ...link
}: {
  /** Where it goes, such as "Back to projects". Read out, and shown when pointed at. */
  label: string
  /** What is shown when pointed at, when going back does more than go back: "Nothing is ticked, so this workout is thrown away." */
  hint?: string
  /** Something is still being saved or thrown away: it turns, and can't be clicked again. */
  busy?: boolean
} & ((Pick<LinkProps, "params" | "search"> & { to: string; onClick?: never }) | { onClick: () => void; to?: never })) {
  const arrow = busy ? <Loader2Icon className="size-4 animate-spin" /> : <ArrowLeftIcon className="size-4" />
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {onClick || busy ? (
          <Button type="button" variant="ghost" size="icon" data-slot="header-back" aria-label={label} disabled={busy} className="-ml-1 shrink-0" onClick={onClick}>
            {arrow}
          </Button>
        ) : (
          <Button asChild variant="ghost" size="icon" data-slot="header-back" className="-ml-1 shrink-0">
            <Link {...(link as LinkProps)} aria-label={label}>
              {arrow}
            </Link>
          </Button>
        )}
      </TooltipTrigger>
      <TooltipContent>{hint ?? label}</TooltipContent>
    </Tooltip>
  )
}
