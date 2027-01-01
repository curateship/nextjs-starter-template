import * as React from "react"
import { MoreHorizontalIcon } from "lucide-react"

import { ViewDropdown } from "@/components/shared/clicked-dropdown"
import type { RecordAction } from "@/components/shared/record-footer"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"

/**
 * The ⋯ of one line inside a card of an open record, such as a line of a
 * room's chat. It offers the same `RecordAction`s a footer does, and what one
 * asks drops from the same spot.
 */
export function LineMenu({ label, actions }: { label: string; actions: RecordAction[] }) {
  const [asking, setAsking] = React.useState<RecordAction | null>(null)
  const start = async (action: RecordAction) => {
    if (action.act) return action.act()
    if (action.before && !(await action.before())) return
    setAsking(action)
  }
  return (
    <>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="ghost" size="icon-sm" aria-label={label}>
            <MoreHorizontalIcon className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {actions.map((action) => (
            <DropdownMenuItem
              key={action.tick}
              disabled={action.busy}
              variant={action.destructive ? "destructive" : "default"}
              onSelect={() => void start(action)}
            >
              <action.icon className="size-4" />
              {action.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {asking?.view ? (
        <ViewDropdown label={asking.label} width={asking.width} onClose={() => setAsking(null)} view={asking.view} />
      ) : null}
    </>
  )
}
