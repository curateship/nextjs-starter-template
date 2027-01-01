import type * as React from "react"

import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

/** How every link written in words looks, for a `Link` to this app's own pages too. A record's name that underlines on hover isn't one of these. */
export const textLinkClassName = cn("rounded-sm font-medium text-foreground underline underline-offset-2", focusRing)

/** A link to another site, in a new tab. */
export function TextLink({ className, ...props }: React.ComponentProps<"a"> & { href: string }) {
  return <a target="_blank" rel="noopener noreferrer" className={cn(textLinkClassName, className)} {...props} />
}
