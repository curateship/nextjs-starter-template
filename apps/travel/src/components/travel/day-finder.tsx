import * as React from "react"

import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import { findDays } from "@/lib/travel/find-day"

const FIND_BOX = "data-find-day"

/**
 * A list of the trip's days with a box on top to find one in (Travel features
 * 9, part 97): "14 Jan", "jan 14", "14" or "Mon". Enter picks the first one
 * listed. The rows are the menu's own, which `children` draws, and only they
 * scroll. Where there is a mouse the box has the keyboard as the list opens;
 * on a phone that would cover the list with one.
 */
export function DayFinder({
  days,
  startDate,
  first,
  last,
  onPick,
  viewportClassName = "max-h-[min(20rem,50vh)]",
  children,
}: {
  days: readonly number[]
  startDate: string | null
  /** A row over the days that is none of them, such as "Ideas", which null stands for. */
  first?: string
  /** The same row under the days instead, where a day is what is mostly picked. */
  last?: string
  /** Enter, on the first row listed. */
  onPick: (day: number | null) => void
  viewportClassName?: string
  children: (day: number | null) => React.ReactNode
}) {
  const [typed, setTyped] = React.useState("")
  const box = React.useRef<HTMLInputElement>(null)
  const rows = React.useRef<HTMLDivElement>(null)
  React.useEffect(() => {
    if (window.matchMedia("(hover: none)").matches) return
    // After the menu has put the keyboard on its own first row.
    const frame = requestAnimationFrame(() => box.current?.focus({ preventScroll: true }))
    return () => cancelAnimationFrame(frame)
  }, [])
  const words = typed.trim().toLowerCase()
  const isFound = (row: string | undefined) => (row?.toLowerCase().startsWith(words) ? [null] : [])
  const found = [...isFound(first), ...findDays(typed, days, startDate), ...isFound(last)]
  return (
    <>
      <div className="p-1">
        <Input
          ref={box}
          {...{ [FIND_BOX]: "" }}
          aria-label="Find a day"
          placeholder={startDate ? "14 Jan, Mon or 14" : "Day 14"}
          autoComplete="off"
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape" || event.key === "Tab") return
            // The menu around it reads letters as the first of a row's name.
            event.stopPropagation()
            if (event.key === "ArrowDown") {
              event.preventDefault()
              rows.current?.querySelector<HTMLElement>("button, [role^=menuitem]")?.focus()
            }
            if (event.key !== "Enter") return
            event.preventDefault()
            if (!found.length) return
            setTyped("")
            onPick(found[0])
          }}
        />
      </div>
      <ScrollArea viewportClassName={viewportClassName}>
        {/* One under another: beside each other, a menu as wide as its rows added all of theirs up (Tyler, 27 Dec 2026: "too big"). */}
        <div ref={rows} className="flex flex-col">
          {found.map((day) => (
            <React.Fragment key={day ?? "first"}>{children(day)}</React.Fragment>
          ))}
          {found.length ? null : <p className="px-2.5 py-1.5 text-muted-foreground">No day matches "{typed.trim()}".</p>}
        </div>
      </ScrollArea>
    </>
  )
}

/** For a menu that moves the keyboard to the row under the mouse: a letter or a number typed there goes in the box. */
export function typeToFind(event: React.KeyboardEvent<HTMLElement>) {
  const box = event.currentTarget.querySelector<HTMLInputElement>(`[${FIND_BOX}]`)
  if (!box || event.target === box || event.key.length !== 1 || event.key === " " || event.metaKey || event.ctrlKey || event.altKey) return
  event.stopPropagation()
  box.focus()
}
