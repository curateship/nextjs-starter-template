import * as React from "react"

import { Button } from "@/components/ui/button"
import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

/**
 * What a search or filter that hides everything says, with Clear filters
 * beside it: on a trip's Board and List, the Trips table, and Places as a
 * list or a map (Travel polish 3, part 17). `elsewhere` names the other tabs
 * the same search does find something on, each a link to it: "1 in Past"
 * (Travel polish 6, part 12).
 */
export function NoMatchLine({
  children,
  elsewhere = [],
  onClear,
}: {
  children: React.ReactNode
  elsewhere?: readonly { label: string; count: number; onOpen: () => void }[]
  onClear: () => void
}) {
  return (
    // A table cell centres its words and keeps them on one line; here they start at the left and wrap on a phone.
    <div className="flex flex-wrap items-center justify-between gap-2 text-left whitespace-normal">
      <p className="text-sm text-muted-foreground">
        {children}
        {elsewhere.map(({ label, count, onOpen }, index) => (
          <React.Fragment key={label}>
            {index ? ", " : " "}
            <button
              type="button"
              onClick={onOpen}
              className={cn("rounded-sm font-medium text-foreground underline underline-offset-4", focusRing)}
            >
              {count} in {label}
            </button>
          </React.Fragment>
        ))}
        {elsewhere.length ? "." : null}
      </p>
      <Button type="button" variant="outline" size="sm" onClick={onClear}>
        Clear filters
      </Button>
    </div>
  )
}
