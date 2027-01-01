import type * as React from "react"

import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

/** A link out of the dashboard, such as a map: every one looks the same. */
export function OutLink({ href, className, children }: { href: string; className?: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className={cn("rounded-sm underline underline-offset-2", focusRing, className)}>
      {children}
    </a>
  )
}
