import type * as React from "react"
import { SearchIcon } from "lucide-react"

import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

/** The round search box beside a page's title or over its cards, on Users, Sounds and Backgrounds. */
export function PageSearch({
  label,
  className,
  ...input
}: { label: string; className?: string } & Omit<React.ComponentProps<typeof Input>, "type" | "aria-label">) {
  return (
    <div className={cn("relative flex min-w-0 items-center", className)}>
      <SearchIcon aria-hidden="true" className="pointer-events-none absolute left-4 size-4 text-muted-foreground" />
      <Input type="search" aria-label={label} className="h-12 rounded-full pl-11 text-base" {...input} />
    </div>
  )
}
