import type * as React from "react"

import type { BodyPart } from "@/lib/fitness/exercise-catalog"
import { cn } from "@/lib/utils"

/**
 * One small coloured icon for each body part (Tyler, 1 Jan 2027, pick 28), on
 * Board, Day, Exercises and Progress: a grey figure with the part in its
 * colour. Back is seen from behind, so its line runs down the middle.
 */
const LOOK: Record<BodyPart, { tile: string; part: React.ReactNode }> = {
  chest: {
    tile: "bg-rose-500/15 text-rose-600 dark:text-rose-300",
    part: <path d="M8 8h3.6v3.6H9.2A1.2 1.2 0 0 1 8 10.4zM12.4 8H16v2.4a1.2 1.2 0 0 1-1.2 1.2h-2.4z" />,
  },
  back: {
    tile: "bg-sky-500/15 text-sky-600 dark:text-sky-300",
    part: <path d="M8 7.8h3.5v7H9.8zM12.5 7.8H16l-1.8 7h-1.7z" />,
  },
  shoulders: {
    tile: "bg-amber-500/15 text-amber-600 dark:text-amber-300",
    part: (
      <>
        <circle cx="6.8" cy="8.8" r="2" />
        <circle cx="17.2" cy="8.8" r="2" />
      </>
    ),
  },
  arms: {
    tile: "bg-violet-500/15 text-violet-600 dark:text-violet-300",
    part: (
      <>
        <rect x="5" y="8" width="2.4" height="7.5" rx="1.2" />
        <rect x="16.6" y="8" width="2.4" height="7.5" rx="1.2" />
      </>
    ),
  },
  core: {
    tile: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300",
    part: <path d="M9 11.5h2.6v2H9zM12.4 11.5H15v2h-2.6zM9 14.2h2.6v1.8H9zM12.4 14.2H15v1.8h-2.6z" />,
  },
  legs: {
    tile: "bg-indigo-500/15 text-indigo-600 dark:text-indigo-300",
    part: (
      <>
        <rect x="8.5" y="15" width="3" height="7.5" rx="1.4" />
        <rect x="12.5" y="15" width="3" height="7.5" rx="1.4" />
      </>
    ),
  },
  other: { tile: "bg-muted text-muted-foreground", part: null },
}

export function BodyPartIcon({ part, className }: { part: BodyPart; className?: string }) {
  const { tile, part: lit } = LOOK[part]
  return (
    <span aria-hidden data-body-part={part} className={cn("inline-flex size-6 shrink-0 items-center justify-center rounded-md", tile, className)}>
      <svg viewBox="0 0 24 24" className="size-[85%]" fill="currentColor">
        <g className={lit ? "text-foreground/25" : undefined}>
          <circle cx="12" cy="4" r="2.4" />
          <rect x="8" y="7.5" width="8" height="8.5" rx="1.6" />
          <rect x="5" y="8" width="2.4" height="7.5" rx="1.2" />
          <rect x="16.6" y="8" width="2.4" height="7.5" rx="1.2" />
          <rect x="8.5" y="15" width="3" height="7.5" rx="1.4" />
          <rect x="12.5" y="15" width="3" height="7.5" rx="1.4" />
        </g>
        {lit}
      </svg>
    </span>
  )
}
