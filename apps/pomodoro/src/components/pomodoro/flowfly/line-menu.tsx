import * as React from "react"

import { ViewDropdown } from "@/components/shared/clicked-dropdown"
import { FoldingMenu, MenuAction } from "@/components/shared/folding-menu"
import type { RecordAction } from "@/components/shared/record-footer"

/**
 * The ⋮ of one line inside a card of an open record, such as a line of a
 * room's chat. It offers the same `RecordAction`s a footer does, and what one
 * asks drops from the same spot.
 */
export function LineMenu({ label, actions }: { label: string; actions: RecordAction[] }) {
  const [open, setOpen] = React.useState(false)
  const [asking, setAsking] = React.useState<RecordAction | null>(null)
  const start = async (action: RecordAction) => {
    setOpen(false)
    if (action.href) return void window.open(action.href, "_blank", "noopener,noreferrer")
    if (action.act) return action.act()
    if (action.before && !(await action.before())) return
    setAsking(action)
  }
  return (
    <>
      <FoldingMenu label={label} fit open={open} onOpenChange={setOpen}>
        {actions.map((action) => (
          <MenuAction
            key={action.tick}
            icon={<action.icon className="size-4" />}
            destructive={action.destructive}
            disabled={action.busy}
            onClick={() => void start(action)}
          >
            {action.label}
          </MenuAction>
        ))}
      </FoldingMenu>
      {asking?.view ? (
        <ViewDropdown label={asking.label} width={asking.width} onClose={() => setAsking(null)} view={asking.view} />
      ) : null}
    </>
  )
}
