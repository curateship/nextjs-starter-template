import type * as React from "react"
import { ChevronDownIcon } from "lucide-react"

import { BodyPartIcon } from "@/components/fitness/body-part-icon"
import { BODY_PART_LABELS, type BodyPart } from "@/lib/fitness/exercise-catalog"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

/** One exercise's card, on the Board and on a shared program's page. */
export const CARD_CLASS = "grid w-full gap-1 overflow-hidden rounded-lg border bg-(--day-card,var(--card)) p-2.5 text-left text-sm shadow-xs"

/** "Chest, 2 exercises" over its cards. A click folds them. */
export function PartCards({
  part,
  count,
  folded,
  onFold,
  add,
  children,
}: {
  part: BodyPart
  count: number
  folded: boolean
  onFold: () => void
  add?: React.ReactNode
  children: React.ReactNode
}) {
  const label = BODY_PART_LABELS[part]
  return (
    <section aria-label={label} className="grid grid-cols-[minmax(0,1fr)] gap-2">
      <div className="group/part flex min-h-7 items-center gap-1">
        <button
          type="button"
          aria-expanded={!folded}
          className={cn("flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded-md px-1 py-0.5 text-left text-xs text-muted-foreground hover:text-foreground", focusRingInset)}
          onClick={onFold}
        >
          <BodyPartIcon part={part} className="size-5" />
          <span className="min-w-0 truncate">
            {label}, {count} {count === 1 ? "exercise" : "exercises"}
          </span>
          <ChevronDownIcon className={cn("size-3.5 shrink-0 transition-transform motion-reduce:transition-none", folded && "-rotate-90")} aria-hidden />
        </button>
        {add}
      </div>
      {folded ? null : <ul className="grid grid-cols-[minmax(0,1fr)] gap-2">{children}</ul>}
    </section>
  )
}
