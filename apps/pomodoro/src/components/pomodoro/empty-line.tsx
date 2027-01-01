import type * as React from "react"

import { cn } from "@/lib/utils"

/**
 * What a list on a member page says when it holds nothing: one centred grey
 * line. The dashed boxes under Room I joined and My hosted room are places for
 * a room rather than empty lists, so they keep their own look.
 */
export function EmptyLine({ className, children }: { className?: string; children: React.ReactNode }) {
  return <p className={cn("col-span-full py-6 text-center text-sm text-muted-foreground", className)}>{children}</p>
}
