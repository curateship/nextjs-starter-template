import * as React from "react"

import { DropdownView } from "@/components/shared/dropdown-view"
import { FormButtons } from "@/components/shared/clicked-dropdown"
import type { ActionView } from "@/components/shared/record-footer"
import { Checkbox } from "@/components/ui/checkbox"
import { WEEK_MONDAY_FIRST, WEEKDAY_NAMES } from "@/lib/fitness/dates"
import { cn } from "@/lib/utils"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * Weekdays to tick in a dropdown, then "Copy to 3 days" (Tyler, 1 Jan 2027,
 * picks 59 and 66). Each row says what the copy does there; a row that can't
 * be ticked says why.
 */
export function CopyToDaysView({
  title,
  tip,
  rowOf,
  busy,
  onCopy,
  ...dropdown
}: ActionView & {
  title: string
  tip?: string
  /** What stands on the weekday, and whether the copy can go there. Null leaves the weekday out. */
  rowOf: (weekday: number) => { line: string; refused?: boolean } | null
  busy: boolean
  /** Answers whether it was copied. */
  onCopy: (weekdays: number[]) => Promise<boolean>
}) {
  const [ticked, setTicked] = React.useState<readonly number[]>([])
  const words = ticked.length ? `Copy to ${ticked.length} ${ticked.length === 1 ? "day" : "days"}` : "Copy"
  return (
    <DropdownView
      title={title}
      tip={tip}
      back={dropdown.back}
      busy={busy}
      dirty={ticked.length > 0}
      onLeave={dropdown.onLeave}
      onSubmit={() => {
        if (ticked.length === 0) return showErrorToast("Tick the days to copy it to first.")
        void onCopy([...ticked]).then((done) => done && dropdown.onClose())
      }}
      footer={<FormButtons submitLabel={words} busy={busy} onCancel={dropdown.onClose} />}
    >
      <ul className="grid grid-cols-[minmax(0,1fr)] gap-0.5" aria-label="Weekdays">
        {WEEK_MONDAY_FIRST.map((weekday) => {
          const row = rowOf(weekday)
          if (!row) return null
          return (
            <li key={weekday}>
              <label
                className={cn(
                  "flex min-h-9 items-center gap-2.5 rounded-md px-2 py-1",
                  row.refused ? "text-muted-foreground" : "cursor-pointer hover:bg-muted has-focus-visible:bg-muted"
                )}
              >
                <Checkbox
                  disabled={row.refused}
                  checked={ticked.includes(weekday)}
                  onCheckedChange={(on) =>
                    setTicked((was) => (on === true ? [...was, weekday] : was.filter((each) => each !== weekday)))
                  }
                />
                <span className="grid min-w-0 leading-tight">
                  <span className="text-sm">{WEEKDAY_NAMES[weekday]}</span>
                  <span className="truncate text-xs text-muted-foreground">{row.line}</span>
                </span>
              </label>
            </li>
          )
        })}
      </ul>
    </DropdownView>
  )
}
