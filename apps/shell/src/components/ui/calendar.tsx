import * as React from "react"
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react"
import { DayPicker, type DropdownProps } from "react-day-picker"

import { cn } from "@/lib/utils"
import { buttonVariants } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

/** The years the heading offers, each side of this one: back to the oldest birthday, and well past any end date. */
const YEARS_BACK = 110
const YEARS_ON = 20

/** The month or the year in the heading, which drops its list (Tyler's polish pick, 1 Jan 2027: "Jump to a month or year"). */
function CaptionChoice({ value, options, onChange, "aria-label": label }: DropdownProps) {
  return (
    <Select
      value={value === undefined ? undefined : String(value)}
      // The picker only reads the value of the change it is handed.
      onValueChange={(next) => onChange?.({ target: { value: next } } as React.ChangeEvent<HTMLSelectElement>)}
    >
      <SelectTrigger
        aria-label={label}
        className="h-7! gap-1 border-transparent bg-transparent px-1.5 font-medium shadow-none hover:bg-muted dark:bg-transparent"
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent position="popper" className="max-h-64 min-w-20">
        {options?.map((option) => (
          <SelectItem key={option.value} value={String(option.value)} disabled={option.disabled}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

/** A month to pick a day from. Its heading goes straight to any month or year. */
function Calendar({
  className,
  classNames,
  showOutsideDays = true,
  ...props
}: React.ComponentProps<typeof DayPicker>) {
  const year = new Date().getFullYear()
  // A day further off than the years offered still opens on its own month.
  const shown = (props.month ?? props.defaultMonth)?.getFullYear() ?? year
  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      captionLayout="dropdown"
      startMonth={new Date(Math.min(year - YEARS_BACK, shown), 0)}
      endMonth={new Date(Math.max(year + YEARS_ON, shown), 11)}
      className={cn("p-1", className)}
      classNames={{
        months: "relative flex flex-col gap-4",
        month: "flex flex-col gap-4",
        month_caption: "flex h-8 items-center justify-center px-8",
        caption_label: "text-sm font-medium",
        dropdowns: "flex items-center",
        // Over the heading, so only its two arrows take a click.
        nav: "pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between [&>button]:pointer-events-auto",
        button_previous: cn(
          buttonVariants({ variant: "ghost", size: "icon-sm" }),
          "text-muted-foreground"
        ),
        button_next: cn(
          buttonVariants({ variant: "ghost", size: "icon-sm" }),
          "text-muted-foreground"
        ),
        month_grid: "w-full border-collapse",
        weekdays: "flex",
        weekday:
          "w-8 text-[0.8rem] font-normal text-muted-foreground",
        week: "mt-1 flex w-full",
        day: "size-8 p-0 text-center text-sm",
        day_button: cn(
          buttonVariants({ variant: "ghost", size: "icon-sm" }),
          "size-8 rounded-md p-0 font-normal aria-selected:opacity-100"
        ),
        // A single selected day: filled with the primary color.
        selected:
          "[&>button]:bg-primary [&>button]:text-primary-foreground [&>button]:hover:bg-primary [&>button]:hover:text-primary-foreground",
        today: "[&>button]:bg-muted [&>button]:text-foreground",
        outside: "text-muted-foreground/60",
        disabled: "text-muted-foreground/40 [&>button]:pointer-events-none",
        hidden: "invisible",
        ...classNames,
      }}
      components={{
        Dropdown: CaptionChoice,
        Chevron: ({ orientation }) =>
          orientation === "left" ? (
            <ChevronLeftIcon className="size-4" />
          ) : (
            <ChevronRightIcon className="size-4" />
          ),
      }}
      {...props}
    />
  )
}

export { Calendar }
