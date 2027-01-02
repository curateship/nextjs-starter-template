import * as React from "react"
import { format } from "date-fns"
import { CalendarIcon } from "lucide-react"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"

/**
 * The standard date field: a button showing the chosen date (or a placeholder)
 * that opens a calendar in a popover. Use this instead of a native
 * `<input type="date">` so the picker looks the same in every browser.
 *
 * `defaultOpen` opens the calendar on first draw, and `onOpenChange` hears
 * every open and close, so a caller can tell a close without a pick.
 * `short` writes the month as three letters, "Nov 10, 2026", for a narrow
 * place such as a widget's ⋮ (Tyler, 10 Nov 2026: "shorten the month text to
 * something like November to Nov").
 *
 * An app that writes its dates the other way round asks for it: `dayFirst`
 * writes "4 Jan 2027", and `weekStartsOn` 1 puts Monday first. `from` and `to`
 * grey the days outside them, and `month` is the one it opens on.
 */
export function DatePicker({
  value,
  onChange,
  id,
  placeholder = "Pick a date",
  disabled,
  className,
  defaultOpen = false,
  onOpenChange,
  short = false,
  dayFirst = false,
  weekStartsOn,
  from,
  to,
  month,
  "aria-invalid": ariaInvalid,
}: {
  value: Date | undefined
  onChange: (date: Date | undefined) => void
  id?: string
  placeholder?: string
  disabled?: boolean
  className?: string
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  short?: boolean
  dayFirst?: boolean
  weekStartsOn?: 0 | 1
  from?: Date
  to?: Date
  month?: Date
  "aria-invalid"?: boolean
}) {
  const [open, setOpenState] = React.useState(defaultOpen)
  const setOpen = (next: boolean) => {
    setOpenState(next)
    onOpenChange?.(next)
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          disabled={disabled}
          aria-invalid={ariaInvalid || undefined}
          className={cn(
            "w-full justify-start px-2.5 font-normal",
            !value && "text-muted-foreground",
            className
          )}
        >
          <CalendarIcon className="size-4 text-muted-foreground" />
          {value ? format(value, dayFirst ? "d MMM yyyy" : short ? "MMM d, yyyy" : "PPP") : placeholder}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          autoFocus
          weekStartsOn={weekStartsOn}
          defaultMonth={month}
          disabled={[...(from ? [{ before: from }] : []), ...(to ? [{ after: to }] : [])]}
          selected={value}
          onSelect={(date) => {
            onChange(date)
            setOpen(false)
          }}
        />
      </PopoverContent>
    </Popover>
  )
}
