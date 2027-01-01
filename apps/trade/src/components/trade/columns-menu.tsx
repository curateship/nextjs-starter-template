import type * as React from "react"
import { EllipsisVerticalIcon, EyeIcon, EyeOffIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

/**
 * A table's ⋮ that hides its columns (Tyler, 10 Nov 2026: "add a 3 dot
 * dropdown here with options to hide certain col"). Each column is a row with
 * an open eye while it shows and an eye with a slash while it is hidden, drawn
 * as the Trade blocks' column rows are; a press swaps it and the menu stays
 * open for the next.
 */
export function ColumnsMenu<Key extends string>({
  columns,
  hidden,
  onToggle,
  size = "icon",
}: {
  columns: readonly { key: Key; label: string }[]
  hidden: readonly string[]
  onToggle: (key: Key) => void
  size?: React.ComponentProps<typeof Button>["size"]
}) {
  return (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="ghost" size={size} aria-label="Columns">
              <EllipsisVerticalIcon className="size-4" />
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent>Columns</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuLabel>Columns</DropdownMenuLabel>
        {columns.map((column) => {
          const isHidden = hidden.includes(column.key)
          const Icon = isHidden ? EyeOffIcon : EyeIcon
          return (
            <DropdownMenuItem
              key={column.key}
              aria-label={`${isHidden ? "Show" : "Hide"} ${column.label}`}
              onSelect={(event) => {
                event.preventDefault()
                onToggle(column.key)
              }}
            >
              <span className={isHidden ? "min-w-0 flex-1 truncate text-muted-foreground" : "min-w-0 flex-1 truncate"}>
                {column.label}
              </span>
              <Icon className="ml-auto size-4 text-muted-foreground" />
            </DropdownMenuItem>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
