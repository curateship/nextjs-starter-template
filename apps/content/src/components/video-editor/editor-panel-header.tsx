import type * as React from "react"

import { DashboardCardTitleHeader } from "@/components/shared/dashboard-card-header"
import { cn } from "@/lib/utils"

/**
 * Words that show whole or not at all. One line tall, and the words wrap onto
 * a second line, out of sight, when the room is short of them; the first line
 * starts with a mark of no width, so the words always have somewhere to wrap
 * to. The words are still read out while hidden.
 */
export function WholeOrHidden({ count = false, children }: { count?: boolean; children: React.ReactNode }) {
  return (
    <span data-panel-count={count || undefined} className="flex h-[1lh] min-w-0 flex-wrap overflow-hidden">
      <span aria-hidden className="h-[1lh] w-0" />
      <span className="whitespace-nowrap">{children}</span>
    </span>
  )
}

/**
 * The heading of an editor's left side panel (Media, Slides, Image, AI tools
 * and the rest): the shell's title header, with its title and its count each
 * shown whole or left out, so a narrow panel shows the icon alone and never a
 * letter or two. The shell's header cuts a word with "…", which in a side
 * panel at its narrowest read "M", "Sl… 1 …" and "I.." (Polish/07 Part 31).
 *
 * The count gives way first: it starts from no width and takes only the room
 * the title leaves, so the title stays while it fits alone. Both giving way
 * together left Trim clips a bare arrow (Polish/15 Part 2).
 */
export function EditorPanelHeader({
  title,
  meta,
  metaPill,
  className,
  ...rest
}: React.ComponentProps<typeof DashboardCardTitleHeader> & {
  /** The count in a grey pill: beside the title, as Media's is, or at the heading's right end, as Trim clips' "18 to check" is. */
  metaPill?: "beside" | "end"
}) {
  return (
    <DashboardCardTitleHeader
      {...rest}
      className={cn("[&>:has([data-panel-count])]:flex-1 [&>:has([data-panel-count])]:basis-0", className)}
      title={<WholeOrHidden>{title}</WholeOrHidden>}
      meta={
        meta && metaPill ? (
          // The line's height is the pill's, so the pill is never cut at its top and bottom.
          <div className={cn("leading-5", metaPill === "end" && "[&>[data-panel-count]]:justify-end")}>
            <WholeOrHidden count>
              <span className="block rounded-full bg-muted px-2 font-medium text-foreground tabular-nums">{meta}</span>
            </WholeOrHidden>
          </div>
        ) : meta ? (
          <WholeOrHidden count>{meta}</WholeOrHidden>
        ) : (
          meta
        )
      }
    />
  )
}
