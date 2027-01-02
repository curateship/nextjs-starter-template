import * as React from "react"
import { ChevronDownIcon } from "lucide-react"

import { FilterRow } from "@/components/admin-dashboard/list-parts"
import { type Choice, ChoiceList, ChoiceWords, needsSearch } from "@/components/shared/choice-list"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

/** One pick in Filter's dropdown: everything, or one of its choices, with a search box over a long list. */
export function FilterChoice<Value extends string>({
  id,
  label,
  value,
  all,
  options: given,
  onPick,
  counts,
}: {
  id: string
  label: string
  value: Value | undefined
  /** The words for no filter: "All types". */
  all: string
  options: readonly Choice<Value>[]
  onPick: (value: Value | undefined) => void
  /** How many records each choice would leave. */
  counts?: Record<string, number>
}) {
  const options = counts ? given.map((option) => ({ ...option, count: counts[option.value] ?? 0 })) : given
  const pick = (next: string) => onPick(options.find((option) => option.value === next)?.value)
  if (needsSearch(options)) return <LongChoice {...{ id, label, value, all, options }} onPick={pick} />
  return (
    <FilterRow id={id} label={label}>
      <Select value={value ?? "all"} onValueChange={pick}>
        <SelectTrigger id={id} className="h-8 w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">{all}</SelectItem>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              <ChoiceWords {...option} />
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FilterRow>
  )
}

function LongChoice({
  id,
  label,
  value,
  all,
  options,
  onPick,
}: {
  id: string
  label: string
  value: string | undefined
  all: string
  options: readonly Choice[]
  onPick: (value: string) => void
}) {
  const [open, setOpen] = React.useState(false)
  const picked = options.find((option) => option.value === value)
  const words = picked ? (picked.text ?? picked.label) : all
  return (
    <FilterRow id={id} label={label}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button id={id} type="button" variant="outline" aria-label={`${label}: ${words}`} className="h-8 w-full justify-between px-2.5 font-normal">
            <span className="truncate">{picked?.label ?? all}</span>
            <ChevronDownIcon aria-hidden className="size-4 text-muted-foreground" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" collisionPadding={16} className="w-(--radix-popover-trigger-width) gap-0 p-0">
          <ChoiceList
            label={label}
            options={[{ value: "all", label: all }, ...options]}
            selected={value ?? "all"}
            onPick={(next) => {
              setOpen(false)
              onPick(next)
            }}
          />
        </PopoverContent>
      </Popover>
    </FilterRow>
  )
}
