import { Link } from "@tanstack/react-router"

import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

/**
 * "Part of Taste of Toronto", on an event of a festival (task events/38, Part
 * 10). The server names a festival only for a visitor who can open it, so
 * there is nothing to check here. Above the card's own link, because the card
 * opens the event and these words open the festival.
 */
export function PartOfFestivalLink({
  festival,
  className,
}: {
  festival: { title: string; slug: string } | null | undefined
  className?: string
}) {
  if (!festival) return null
  return (
    <p className={cn("text-sm", className)}>
      <Link
        to="/festivals/$slug"
        params={{ slug: festival.slug }}
        className={cn("relative z-10 rounded-sm font-medium wrap-anywhere hover:underline", focusRing)}
      >
        Part of {festival.title}
      </Link>
    </p>
  )
}
