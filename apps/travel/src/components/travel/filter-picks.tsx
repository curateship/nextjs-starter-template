import * as React from "react"
import { ChevronDownIcon } from "lucide-react"

import { FilterRow } from "@/components/admin-dashboard/list-parts"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

const ANY = "any"

/**
 * One filter's row in Filter: a label, then its Select, with "any" as the
 * first choice, which clears it. The choices are fixed lists, so whatever is
 * picked is one of them.
 */
export function FilterSelect<T extends string>({
  id,
  label,
  value,
  anyLabel,
  options,
  onChange,
}: {
  id: string
  label: string
  value: T | undefined
  anyLabel: string
  options: readonly (readonly [T, string])[]
  onChange: (next: T | undefined) => void
}) {
  return (
    <FilterRow id={id} label={label}>
      <Select value={value ?? ANY} onValueChange={(next) => onChange(next === ANY ? undefined : (next as T))}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ANY}>{anyLabel}</SelectItem>
          {options.map(([option, text]) => (
            <SelectItem key={option} value={option}>
              {text}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FilterRow>
  )
}

/**
 * A row of Filter that takes several choices (Travel features 9, parts 142 and
 * 143): a button that looks like the Selects beside it and drops a list of
 * tick boxes, which stays open for ticking more than one. None ticked is any,
 * and so is every one. `more` goes at the end of a choice's line.
 */
export function FilterPicks({
  id,
  label,
  picked,
  anyLabel,
  words,
  options,
  onChange,
  more,
  children,
}: {
  id: string
  label: string
  picked: readonly string[]
  anyLabel: string
  /** What is picked, in words, for the button. */
  words: string
  options: readonly { value: string; label: React.ReactNode }[]
  onChange: (next: string[]) => void
  more?: (value: string) => React.ReactNode
  /** Under the choices, such as Weekends. */
  children?: React.ReactNode
}) {
  const set = (value: string, on: boolean) => {
    const next = options.map((each) => each.value).filter((each) => (each === value ? on : picked.includes(each)))
    onChange(next.length === options.length ? [] : next)
  }
  return (
    <FilterRow id={id} label={label}>
      <Popover>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            aria-label={`${label}: ${picked.length ? words : anyLabel}`}
            className="w-full justify-between border-input bg-transparent pr-2 pl-2.5 font-normal dark:bg-input/30"
          >
            <span className="min-w-0 truncate">{picked.length ? words : anyLabel}</span>
            <ChevronDownIcon className="size-4 shrink-0 text-muted-foreground" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" aria-label={label} className="w-72 p-1">
          <ScrollArea viewportClassName="max-h-[min(20rem,var(--radix-popover-content-available-height))]">
            <ul className="grid grid-cols-[minmax(0,1fr)]">
              {options.map((option) => (
                <li key={option.value} className="group/pick flex min-h-8 items-center gap-1 rounded-md pr-1 hover:bg-muted focus-within:bg-muted">
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 py-1.5 pl-2 text-sm">
                    <Checkbox checked={picked.includes(option.value)} onCheckedChange={(on) => set(option.value, on === true)} />
                    {option.label}
                  </label>
                  {more?.(option.value)}
                </li>
              ))}
            </ul>
            {children}
          </ScrollArea>
        </PopoverContent>
      </Popover>
    </FilterRow>
  )
}
