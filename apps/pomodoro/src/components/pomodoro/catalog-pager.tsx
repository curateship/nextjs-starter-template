import * as React from "react"

import { EmptyLine } from "@/components/pomodoro/empty-line"
import { PageButtons } from "@/components/pomodoro/page-buttons"
import { plural } from "@/lib/format/plural"

/**
 * The line under a picker's cards: "1–8 of 8 sounds" on the left and, once
 * there is a second page, Previous, the page numbers and Next on the right. Drawn
 * to Tyler's Sounds design of 7 Oct 2026; he asked for the same line on the
 * Theme page the same day.
 *
 * With one page the pager is not drawn at all, because it would be two
 * greyed-out arrows and a lone "1".
 */
export function CatalogPager({
  noun,
  total,
  first,
  shownCount,
  page,
  pages,
  onPage,
}: {
  /** What is being counted, singular: "sound", "background". */
  noun: string
  total: number
  first: number
  shownCount: number
  page: number
  pages: number
  onPage: (page: number) => void
}) {
  const line = React.useRef<HTMLDivElement>(null)
  // The tag filter only ever narrows to tags some item carries, so nothing
  // to count means the catalogue itself is empty. "1–0 of 0" said nothing.
  if (total === 0)
    return (
      <EmptyLine>No {plural(2, noun)} here yet.</EmptyLine>
    )
  return (
    <div ref={line} className="flex flex-wrap items-center justify-between gap-3">
      <span className="font-mono text-xs text-muted-foreground">
        {first + 1} to {first + shownCount} of {total} {plural(total, noun)}
      </span>
      <PageButtons
        page={page}
        pages={pages}
        label={`Pages of ${plural(2, noun)}`}
        onPage={(next) => {
          onPage(next)
          // The next page starts at its first card, which sits above this line
          // in the same box.
          line.current?.parentElement?.scrollIntoView({ block: "start" })
        }}
      />
    </div>
  )
}
