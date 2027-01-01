import type * as React from "react"

import { Button } from "@/components/ui/button"

/** Says under a tab's header what a filter leaves out, with the way to bring it back. */
export function HiddenLine({ label, onShow, children }: { label: string; onShow: () => void; children: React.ReactNode }) {
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-x-2 border-b px-4 py-2 text-sm text-muted-foreground">
      <span>{children}</span>
      <Button type="button" variant="ghost" size="sm" aria-label={label} onClick={onShow}>
        Show
      </Button>
    </div>
  )
}

/**
 * "2 hidden by the filter" on the Day, Map and Photos tabs, which have one day
 * or none to say it on (Travel trips 4, part 15). Left off while nothing at
 * all matches, which the header's own line says.
 */
export const HiddenByFilter = ({ count, onShow }: { count: number; onShow?: () => void }) =>
  count && onShow ? (
    <HiddenLine label="Show everything the filter hides" onShow={onShow}>
      {count} hidden by the filter
    </HiddenLine>
  ) : null
