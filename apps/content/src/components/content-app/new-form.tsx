import type * as React from "react"
import { Loader2Icon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"

/**
 * The inside of a New dropdown opened from more than one place, such as New
 * account and New rack (Polish/23 Part 32). It looks as the shell's
 * `NewRecordDropdown` does: no title bar and no Cancel, the boxes, then
 * Create at the bottom right. Put it in a `ViewDropdown`. A click outside
 * shuts it, and whoever holds the typed words keeps them for next time.
 */
export function NewForm({
  label,
  submitLabel,
  busy,
  onSubmit,
  children,
}: {
  /** The form's name, read out: "New account". */
  label: string
  submitLabel: string
  busy: boolean
  onSubmit: () => void
  children: React.ReactNode
}) {
  return (
    <ScrollArea className="flex min-h-0 flex-1 flex-col" viewportClassName="min-h-0 flex-1">
      <form
        noValidate
        aria-label={label}
        className="grid grid-cols-[minmax(0,1fr)] gap-4 p-3"
        onKeyDown={(event) => {
          // An Enter still held down from opening this never sends it.
          if (event.key === "Enter" && event.repeat) event.preventDefault()
        }}
        onSubmit={(event) => {
          event.preventDefault()
          event.stopPropagation()
          onSubmit()
        }}
      >
        {children}
        <div className="flex items-center justify-end">
          <Button type="submit" disabled={busy}>
            {busy ? <Loader2Icon className="size-4 animate-spin" /> : null}
            {submitLabel}
          </Button>
        </div>
      </form>
    </ScrollArea>
  )
}
