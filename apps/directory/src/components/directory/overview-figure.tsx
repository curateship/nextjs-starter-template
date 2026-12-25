import { focusRingInset } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

/**
 * One big number on an Overview and the line saying what it counts. The whole
 * of it opens the list it counts (polish/18, Part 38), as the rows in the
 * widgets beside it open their records. Money comes as text, already written
 * in its currency.
 */
export function OverviewFigure({ value, line, onPress }: { value: number | string; line: string; onPress: () => void }) {
  return (
    <button
      type="button"
      className={cn("grid w-full flex-1 cursor-pointer content-start gap-1 p-3 text-left hover:bg-muted", focusRingInset)}
      onClick={onPress}
    >
      <span className="text-3xl font-semibold tabular-nums">{typeof value === "number" ? value.toLocaleString() : value}</span>
      <span className="text-sm text-muted-foreground">{line}</span>
    </button>
  )
}
