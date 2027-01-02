import * as React from "react"
import { Link, useLocation } from "@tanstack/react-router"
import type { LucideIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Card } from "@/components/ui/card"
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { pageGutter } from "@/lib/layout/shell-gutter"
import type { BUSINESS_ENTRY_PATHS, MEMBER_ENTRY_PATHS } from "@/lib/my-dashboard/entries"
import { cn } from "@/lib/utils"

type EntryPath =
  | (typeof MEMBER_ENTRY_PATHS)[keyof typeof MEMBER_ENTRY_PATHS]
  | (typeof BUSINESS_ENTRY_PATHS)[keyof typeof BUSINESS_ENTRY_PATHS]

export type MenuEntry = {
  label: string
  to: EntryPath
  /** What the address keeps from entry to entry, such as the listing picked at the top. */
  search?: { listing?: string }
  icon: LucideIcon
  /** What is new on that page, in the same number the page says, and what it counts: "to answer". Left off at none. */
  count?: { of: number; words: string }
}

/**
 * A front dashboard: its left list, and the page picked from it (Tyler, 1 Jan
 * 2027: "Left list"). On a phone the list is a row over the page that slides
 * sideways, opened at the entry showing.
 */
export function DashboardColumns({
  label,
  entries,
  children,
}: {
  /** What the list is, read out: "Your account". */
  label: string
  entries: MenuEntry[]
  children: React.ReactNode
}) {
  const path = useLocation({ select: (location) => location.pathname.replace(/\/+$/, "") })
  const list = React.useRef<HTMLUListElement>(null)

  React.useEffect(() => {
    const showing = list.current?.querySelector('[aria-current="page"]')
    const box = showing?.closest('[data-slot="scroll-area-viewport"]')
    if (!showing || !box) return
    const at = showing.getBoundingClientRect()
    const around = box.getBoundingClientRect()
    box.scrollLeft += at.left - around.left - (around.width - at.width) / 2
  }, [path])

  return (
    <div className="grid grid-cols-1 items-start md:grid-cols-[13rem_minmax(0,1fr)]" style={{ gap: pageGutter }}>
      <Card className="min-w-0 py-0">
        <nav aria-label={label}>
          <ScrollArea>
            <ul ref={list} className="flex gap-1 p-2 md:flex-col">
              {entries.map(({ label: name, to, search, icon: Icon, count }) => (
                <li key={to} className="shrink-0">
                  <Link
                    to={to}
                    search={search ?? {}}
                    // Without it the link for Overview also reads as open on every page under it.
                    activeOptions={{ exact: true }}
                    aria-current={path === to ? "page" : undefined}
                    className={cn(
                      "flex h-8 items-center gap-2 rounded-md px-3 text-sm whitespace-nowrap text-muted-foreground transition-colors hover:bg-accent/40 hover:text-foreground aria-[current=page]:bg-accent aria-[current=page]:font-medium aria-[current=page]:text-foreground",
                      focusRingInset
                    )}
                  >
                    <Icon className="size-4 shrink-0" aria-hidden="true" />
                    {name}
                    {count?.of ? (
                      <Badge variant="secondary" className="md:ml-auto">
                        {count.of.toLocaleString()}
                        <span className="sr-only"> {count.words}</span>
                      </Badge>
                    ) : null}
                  </Link>
                </li>
              ))}
            </ul>
            <ScrollBar orientation="horizontal" className="md:hidden" />
          </ScrollArea>
        </nav>
      </Card>
      <div className="flex min-w-0 flex-col" style={{ gap: pageGutter }}>
        {children}
      </div>
    </div>
  )
}
