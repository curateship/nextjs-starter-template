import type * as React from "react"

import { Button } from "@/components/ui/button"
import { usePublicHeader } from "@/lib/branding"
import { cn } from "@/lib/utils"

/**
 * On a phone the forms come after everything about the property, so its first
 * card has a button to each one. From `lg` up they stand beside it and the
 * buttons are not there.
 *
 * It scrolls and moves the focus itself instead of linking to `#ask`: a new
 * address would read the page again.
 */
export function JumpToForms({ forms }: { forms: { id: string; label: string }[] }) {
  if (!forms.length) return null
  const jump = (id: string) => {
    const form = document.getElementById(id)
    form?.scrollIntoView({ block: "start" })
    form?.focus({ preventScroll: true })
  }
  return (
    <nav aria-label="Forms on this page" className="flex flex-wrap gap-2 lg:hidden">
      {forms.map(({ id, label }) => (
        <Button key={id} type="button" variant="outline" onClick={() => jump(id)}>
          {label}
        </Button>
      ))}
    </nav>
  )
}

/** Where a jump lands. It stops below a header that stays on screen, not behind it. */
export function FormSpot({ id, children }: { id: string; children: React.ReactNode }) {
  const sticky = usePublicHeader().sticky
  return (
    <div id={id} tabIndex={-1} className={cn("min-w-0 outline-none", sticky ? "scroll-mt-24" : "scroll-mt-4")}>
      {children}
    </div>
  )
}
