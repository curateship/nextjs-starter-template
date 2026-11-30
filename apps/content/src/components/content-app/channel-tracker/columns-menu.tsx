import { EllipsisVerticalIcon } from "lucide-react"

import { Hint } from "@/components/social/hint"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

/** The ⋮ over a list's last column: a tick per column that can be hidden, the menu staying open between ticks. */
export function ColumnsMenu<Column extends string>({
  columns,
  hidden,
  onToggle,
}: {
  columns: ReadonlyArray<{ key: Column; label: string }>
  hidden: ReadonlySet<Column>
  onToggle: (column: Column) => void
}) {
  return (
    <DropdownMenu>
      <Hint label="Show or hide columns">
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Show or hide columns">
            <EllipsisVerticalIcon className="size-4" />
          </Button>
        </DropdownMenuTrigger>
      </Hint>
      <DropdownMenuContent align="end" className="min-w-44">
        <DropdownMenuLabel>Columns</DropdownMenuLabel>
        {columns.map((column) => (
          <DropdownMenuCheckboxItem
            key={column.key}
            checked={!hidden.has(column.key)}
            onCheckedChange={() => onToggle(column.key)}
            onSelect={(event) => event.preventDefault()}
          >
            {column.label}
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
