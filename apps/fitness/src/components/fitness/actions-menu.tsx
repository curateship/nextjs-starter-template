import * as React from "react"
import { EllipsisVerticalIcon, Loader2Icon } from "lucide-react"

import { CrmRowMenu } from "@/components/crm/crm-row"
import type { RecordAction } from "@/components/shared/record-footer"
import { useRowActions } from "@/components/shared/three-panel/row-actions"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

/**
 * A ⋮ holding the same `RecordAction`s an open record's footer has, so a day,
 * a card and its panel never offer different things. What a row asks first
 * drops from the same ⋮. The red one is last, under a line.
 */
export function ActionsMenu({
  label,
  actions,
  busy = false,
  size = "icon",
  className,
  trigger,
}: {
  /** What it is for: "More for Push". */
  label: string
  actions: RecordAction[]
  busy?: boolean
  size?: "icon" | "icon-sm"
  className?: string
  /** The button that opens it, when it isn't the ⋮, such as "+ Add". */
  trigger?: React.ReactElement
}) {
  const { items, asked } = useRowActions()
  const rows = items(actions)
  if (rows.length === 0) return null
  const red = rows.filter((row) => row.destructive)
  const draw = (row: (typeof rows)[number]) => (
    <DropdownMenuItem key={row.label} variant={row.destructive ? "destructive" : undefined} onSelect={row.onSelect}>
      {row.icon}
      {row.label}
    </DropdownMenuItem>
  )
  return (
    <>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          {trigger ?? (
            <Button type="button" variant="ghost" size={size} aria-label={label} className={className}>
              {busy ? <Loader2Icon className="animate-spin" /> : <EllipsisVerticalIcon />}
            </Button>
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-max min-w-52">
          {rows.filter((row) => !row.destructive).map(draw)}
          {red.length && red.length < rows.length ? <DropdownMenuSeparator /> : null}
          {red.map(draw)}
        </DropdownMenuContent>
      </DropdownMenu>
      {asked}
    </>
  )
}

/** One action as a button of its own, such as the + on a body part. What it asks drops from the button. */
export function ActionButton({ action, ...props }: { action: RecordAction } & React.ComponentProps<typeof Button>) {
  const { start, asked } = useRowActions()
  return (
    <>
      <Button
        type="button"
        aria-label={action.label}
        {...props}
        onClick={(event) => {
          event.stopPropagation()
          if (event.detail < 2) start(action)
        }}
      />
      {asked}
    </>
  )
}

/** The same rows from a right-click, or a press and hold. `menu` is drawn once beside the list. */
export function useActionsAt(actionsOf: (id: string) => RecordAction[]) {
  const [at, setAt] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const { items, asked } = useRowActions()
  const rows = at ? items(actionsOf(at.id)) : []
  return {
    openAt: setAt,
    menu: (
      <>
        {at && rows.length ? <CrmRowMenu at={at} massSelect={null} items={rows} onClose={() => setAt(null)} /> : null}
        {asked}
      </>
    ),
  }
}
