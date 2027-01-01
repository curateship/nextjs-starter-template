import { FilterRow } from "@/components/admin-dashboard/list-parts"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

/** One pick in Filter's dropdown: everything, or one of a few. */
export function FilterChoice<Value extends string>({
  id,
  label,
  value,
  all,
  options,
  onPick,
}: {
  id: string
  label: string
  value: Value | undefined
  /** The words for no filter: "All types". */
  all: string
  options: readonly { value: Value; label: string }[]
  onPick: (value: Value | undefined) => void
}) {
  return (
    <FilterRow id={id} label={label}>
      <Select value={value ?? "all"} onValueChange={(next) => onPick(options.find((option) => option.value === next)?.value)}>
        <SelectTrigger id={id} className="h-8 w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">{all}</SelectItem>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FilterRow>
  )
}
