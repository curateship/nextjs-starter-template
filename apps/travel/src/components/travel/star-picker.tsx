import { StarIcon } from "lucide-react"

import { STAR_ON } from "@/components/travel/stars"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

/**
 * Five stars to click, the same size everywhere a rating is given: Rate the
 * trip, an activity and a place. Each is 32px, big enough for a thumb, and
 * they shrink together where a panel is too narrow. A click on the rating it
 * has already takes it away.
 */
export function StarPicker({
  label,
  value,
  disabled = false,
  className,
  onPick,
}: {
  label: string
  value: number | null
  disabled?: boolean
  className?: string
  onPick: (stars: number | null) => void
}) {
  return (
    <div className={cn("flex min-w-0 items-center", className)} role="group" aria-label={label}>
      {[1, 2, 3, 4, 5].map((stars) => (
        <button
          key={stars}
          type="button"
          aria-label={`${stars} of 5`}
          aria-pressed={value === stars}
          disabled={disabled}
          className={cn(
            "grid h-8 max-w-8 min-w-0 flex-1 cursor-pointer basis-8 place-items-center rounded-md enabled:hover:bg-muted disabled:cursor-default",
            focusRingInset
          )}
          onClick={() => onPick(value === stars ? null : stars)}
        >
          <StarIcon className={cn("size-5", value !== null && stars <= value ? STAR_ON : "text-muted-foreground")} />
        </button>
      ))}
    </div>
  )
}
