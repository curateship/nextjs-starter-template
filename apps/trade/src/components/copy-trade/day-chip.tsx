import { XIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { formatDate } from "@/lib/format/format-time"
import { dayStart, type DayKey } from "@/lib/trade/pnl/periods"

/** The day picked in a calendar, over the trades it leaves. A click lists every day again. */
export function DayChip({ day, onClear }: { day: DayKey; onClear: () => void }) {
  const words = formatDate(new Date(dayStart(day)))
  return (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      aria-label={`Only trades from ${words}. Show every day`}
      onClick={onClear}
    >
      {words}
      <XIcon />
    </Button>
  )
}
