import { focusRingInset } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

// It scrolls when its widget is dragged shorter than the line under the number.
const box = "grid min-h-0 w-full flex-1 content-start gap-1 overflow-y-auto p-3 text-left"

/**
 * One big number on an Overview and the line saying what it counts, the same on
 * every dashboard. The whole card opens the list it counts, as the rows in the
 * lists beside it open their records. A number with no list behind it is not a
 * button. Money comes as text, already written in its currency.
 */
export function NumberCard({ value, line, onOpen }: { value: number | string; line: string; onOpen?: () => void }) {
  const words = (
    <>
      <span className="text-3xl font-semibold tabular-nums">{typeof value === "number" ? value.toLocaleString() : value}</span>
      <span className="text-sm text-muted-foreground">{line}</span>
    </>
  )
  if (!onOpen) return <div className={box}>{words}</div>
  return (
    <button type="button" className={cn(box, "cursor-pointer hover:bg-muted", focusRingInset)} onClick={onOpen}>
      {words}
    </button>
  )
}
