import type * as React from "react"

import { Card, CardContent } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

export type IdeaRow = { key: string; title: string; reason: string; ticked: boolean }

/** The AI's answer as rows, all ticked. */
export const ideaRows = <T extends { title: string; reason: string }>(items: readonly T[]) =>
  items.map((item, index) => ({ ...item, key: `${index} ${item.title}`, ticked: true }))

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
  const ticked = rows.filter((row) => row.ticked).length
  const change = (key: string, patch: Partial<IdeaRow>) => onChange((was) => was.map((row) => (row.key === key ? { ...row, ...patch } : row)))
  return (
    <Card size="sm">
      <CardContent className="grid gap-3">
        <Label className="w-fit">
          <Checkbox
            checked={ticked === rows.length ? true : ticked ? "indeterminate" : false}
            onCheckedChange={(on) => onChange((was) => was.map((row) => ({ ...row, ticked: on === true })))}
          />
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
            <Input
              aria-label="Name"
              value={row.title}
              maxLength={200}
              disabled={!row.ticked}
              onChange={(event) => change(row.key, { title: event.target.value })}
            />
            {row.reason ? <p className="col-start-3 text-xs text-muted-foreground">{row.reason}</p> : null}
          </div>
        ))}
      </CardContent>
    </Card>
  )
}
