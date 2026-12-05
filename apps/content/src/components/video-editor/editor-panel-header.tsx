import type * as React from "react"

import { DashboardCardTitleHeader } from "@/components/shared/dashboard-card-header"

/**
 * Words that show whole or not at all. One line tall, and the words wrap onto
 * a second line, out of sight, when the room is short of them; the first line
 * starts with a mark of no width, so the words always have somewhere to wrap
 * to. The words are still read out while hidden.
 */
export function WholeOrHidden({ children }: { children: React.ReactNode }) {
  return (
    <span className="flex h-[1lh] min-w-0 flex-wrap overflow-hidden">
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
 */
export function EditorPanelHeader({
  title,
  meta,
  ...rest
}: React.ComponentProps<typeof DashboardCardTitleHeader>) {
  return (
    <DashboardCardTitleHeader
      {...rest}
      title={<WholeOrHidden>{title}</WholeOrHidden>}
      meta={meta ? <WholeOrHidden>{meta}</WholeOrHidden> : meta}
    />
  )
}
