import type * as React from "react"
import { Loader2Icon } from "lucide-react"

import type { RecordAction } from "@/components/shared/record-footer"
import { Button } from "@/components/ui/button"

/** A record's video or image, first in its body and from edge to edge of the panel. Everything under it is a card. */
export function RecordMedia({ children }: { children: React.ReactNode }) {
  return <div className="-mx-[var(--panel-gutter)] border-b bg-muted/40">{children}</div>
}

/**
 * A tracked video's first buttons, straight under its player (Misc 16, of Save
 * to Vault and Open on YouTube). The rest stay in the footer's ⋮. Each fills
 * its share of the line, and goes under the other where both don't fit.
 */
export function MediaActions({ actions }: { actions: RecordAction[] }) {
  return (
    <div className="flex flex-wrap gap-2 py-3.75">
      {actions.map((action) => {
        const Icon = action.busy ? Loader2Icon : action.icon
        return (
          <Button key={action.tick} type="button" variant="outline" className="max-w-full grow" disabled={action.busy} onClick={action.act}>
            <Icon className={action.busy ? "animate-spin" : undefined} />
            {action.label}
          </Button>
        )
      })}
    </div>
  )
}
