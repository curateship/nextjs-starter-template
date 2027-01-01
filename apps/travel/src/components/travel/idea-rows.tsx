import type * as React from "react"

import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ACTIVITY_NAME_MAX } from "@/lib/travel/rules"
import { cn } from "@/lib/utils"

export type IdeaRow = { key: string; title: string; reason: string; ticked: boolean }

/** The AI's answer as rows, all ticked. */
export const ideaRows = <T extends { title: string; reason: string }>(items: readonly T[]) =>
  items.map((item, index) => ({ ...item, key: `${index} ${item.title}`, ticked: true }))

/** What is ticked of some rows, for the box that ticks them all. */
export const tickState = (rows: readonly { ticked: boolean }[]) => {
  const on = rows.filter((row) => row.ticked).length
  return on === rows.length ? true : on ? "indeterminate" : false
}

/** A suggestion's name. A click on one that isn't ticked ticks it, and so does typing in it (Travel trips 4, part 22). */
export function SuggestedName({ row, onChange }: { row: Pick<IdeaRow, "title" | "ticked">; onChange: (patch: { title?: string; ticked: true }) => void }) {
  return (
    <Input
      aria-label="Name"
      value={row.title}
      maxLength={ACTIVITY_NAME_MAX}
      className={cn(!row.ticked && "text-muted-foreground")}
      onClick={() => (row.ticked ? undefined : onChange({ ticked: true }))}
      onChange={(event) => onChange({ title: event.target.value, ticked: true })}
    />
  )
}

/** Places the AI names, each with a tick, its name to change and why it's worth going, in Suggest Ideas and Suggest more with AI. */
export function IdeaRows<T extends IdeaRow>({
  rows,
  icon,
  onChange,
}: {
  rows: readonly T[]
  icon: (row: T) => React.ReactNode
  onChange: React.Dispatch<React.SetStateAction<T[]>>
}) {
  const change = (key: string, patch: Partial<IdeaRow>) => onChange((was) => was.map((row) => (row.key === key ? { ...row, ...patch } : row)))
  return (
    <>
      <Label className="w-fit">
        <Checkbox checked={tickState(rows)} onCheckedChange={(on) => onChange((was) => was.map((row) => ({ ...row, ticked: on === true })))} />
        Select all
      </Label>
      {rows.map((row) => (
        <div key={row.key} className="grid grid-cols-[auto_auto_minmax(0,1fr)] items-center gap-x-2 gap-y-1">
          <Checkbox
            checked={row.ticked}
            onCheckedChange={(on) => change(row.key, { ticked: on === true })}
            aria-label={`Add ${row.title || "this place"}`}
          />
          {icon(row)}
          <SuggestedName row={row} onChange={(patch) => change(row.key, patch)} />
          {row.reason ? <p className="col-start-3 text-xs text-muted-foreground">{row.reason}</p> : null}
        </div>
      ))}
    </>
  )
}
