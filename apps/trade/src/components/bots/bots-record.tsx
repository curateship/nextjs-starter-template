import * as React from "react"
import { TypeIcon } from "lucide-react"

import { ActionRow, TextPickRow } from "@/components/crm/crm-record-menu"
import { DashboardCardHeaderIcon, dashboardCardHeadingClassName } from "@/components/shared/dashboard-card-header"
import { PickGroup } from "@/components/shared/notes/pick-rows"
import { TabbedMenu } from "@/components/shared/notes/tabbed-menu"
import { PropertyBoxRow } from "@/components/shared/property-rows"
import type { RecordAction } from "@/components/shared/record-footer"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useSyncedDraft } from "@/lib/hooks/use-synced-draft"
import { cn } from "@/lib/utils"

/** A record's own name, in a box that saves when it is left or on Enter. */
export function NameRow({
  value,
  placeholder,
  note,
  onCommit,
}: {
  value: string
  /** What it is called while it has no name of its own. */
  placeholder?: string
  /** What naming it does, under the box. */
  note?: string
  onCommit: (name: string) => void
}) {
  const id = React.useId()
  const [draft, setDraft] = useSyncedDraft(value)
  const commit = () => {
    if (draft.trim() !== value) onCommit(draft.trim())
  }
  return (
    <PropertyBoxRow icon={<TypeIcon />} label="Name" value={value || placeholder || "None"}>
      <div className="grid gap-1.5">
        <Label htmlFor={id}>Name</Label>
        <Input
          id={id}
          className="h-8"
          value={draft}
          placeholder={placeholder}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === "Enter") commit()
          }}
        />
        {note ? <p className="text-xs text-muted-foreground">{note}</p> : null}
      </div>
    </PropertyBoxRow>
  )
}

/**
 * The recipe's ⋮ in its canvas's header, where no right panel shows the
 * recipe: its Name and its actions, then a tab for each extra list.
 */
export function RecordMenu({
  label,
  name,
  actions,
  start,
  tabs = [],
}: {
  /** "Recipe menu". */
  label: string
  /**
   * Tabs after General, such as a recipe's Saved results. `content` is given
   * the call that shuts the menu, for a row that leaves the page.
   */
  tabs?: { value: string; label: string; content: (close: () => void) => React.ReactNode }[]
  name: { value: string; onCommit: (name: string) => void }
  actions: RecordAction[]
  /** Does one, or asks first: `useRowActions().start`. */
  start: (action: RecordAction) => void
}) {
  const [open, setOpen] = React.useState(false)
  return (
    <TabbedMenu
      label={label}
      align="end"
      width="20.4rem"
      open={open}
      onOpenChange={setOpen}
      tabs={[
        {
          value: "general",
          label: "General",
          content: (
            <div className="grid gap-3 p-3">
              <PickGroup title="Details">
                <TextPickRow label="Name" value={name.value} onCommit={name.onCommit} />
              </PickGroup>
              <div className="grid">
                {actions.map((action) => (
                  <ActionRow
                    key={action.tick}
                    icon={<action.icon className="size-4" />}
                    destructive={action.destructive}
                    disabled={action.busy}
                    onClick={() => {
                      setOpen(false)
                      start(action)
                    }}
                  >
                    {action.label}
                  </ActionRow>
                ))}
              </div>
            </div>
          ),
        },
        ...tabs.map((tab) => ({ value: tab.value, label: tab.label, content: tab.content(() => setOpen(false)) })),
      ]}
    />
  )
}

/**
 * The icon and title at the start of a Bots right panel's header, one shape
 * for the Recipe, Backtest and Bot panels and a recipe's step (Tyler, 11 Nov
 * 2026: "the overview right panel header and the nodes header alignment is
 * not the same", then "Copy the node header left padding"). It is the step
 * header's: the icon's 16px square at the header's own padding, 10px to the
 * title, in the dashboard heading's type. No grey line under the title
 * ("remove this", of the recipe's name). `note` follows the title, as a step
 * not yet added says so.
 */
export function RightPanelHeading({
  icon,
  title,
  note,
}: {
  /** The drawn icon, such as `<WorkflowIcon />`. */
  icon?: React.ReactNode
  title: React.ReactNode
  note?: React.ReactNode
}) {
  return (
    <span className="flex min-w-0 flex-1 items-center gap-2.5">
      {icon ? <DashboardCardHeaderIcon>{icon}</DashboardCardHeaderIcon> : null}
      <h2 className={cn("min-w-0 truncate", dashboardCardHeadingClassName)}>{title}</h2>
      {note ? <span className="min-w-0 truncate text-xs text-muted-foreground">{note}</span> : null}
    </span>
  )
}
