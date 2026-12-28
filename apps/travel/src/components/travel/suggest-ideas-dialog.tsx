import * as React from "react"
import { Loader2Icon, SparklesIcon } from "lucide-react"

import { AiReading, AiRefused } from "@/components/travel/ai-window"
import { ActivityTypeIcon } from "@/components/travel/type-icon"
import { useAiAnswer } from "@/components/travel/use-ai-answer"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { FormDialog } from "@/components/ui/form-dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { createIdeas, suggestIdeas, type IdeaItem, type MadePlan } from "@/lib/api/travel/trip-draft"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import type { ActivityType } from "@/lib/travel/activity-types"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { showErrorToast } from "@/lib/toast/error-toast"

type Row = IdeaItem & { key: string; ticked: boolean }

const places = (count: number) => (count === 1 ? "1 place" : `${count} places`)

/**
 * Suggest Ideas, from "+ Add" (Travel features 3, part 9; Tyler, 5 Nov 2026:
 * "+ Add, checked first"). Opening it asks the AI for 10 places in the trip's
 * destination that aren't on the trip yet. They show ticked, each with why
 * it's worth going, to untick or rename; only the ticked ones go into Ideas,
 * never onto a day. Closing it before then asks first. Ask again asks for
 * another ten in the same window (Travel polish 6, part 27).
 */
export function SuggestIdeasDialog({
  open,
  tripId,
  types,
  onClose,
  onMade,
}: {
  open: boolean
  tripId: string
  types: readonly ActivityType[]
  onClose: () => void
  /** The places were added; the trip reloads, then the window closes. */
  onMade: () => Promise<void>
}) {
  const { answer, reason, reading, ask } = useAiAnswer<{ items: IdeaItem[] }>(open)
  const [rows, setRows] = React.useState<Row[]>([])
  const [run, busy] = useAsyncAction(getTravelErrorMessage)
  const typesById = React.useMemo(() => new Map(types.map((type) => [type.id, type])), [types])

  const suggest = () =>
    void ask(
      () => suggestIdeas(tripId),
      ({ items }) => setRows(items.map((item, index) => ({ ...item, key: `${index} ${item.title}`, ticked: true })))
    )
  // Each opening asks at once.
  const opened = React.useEffectEvent(suggest)
  React.useEffect(() => {
    if (open) opened()
  }, [open])

  const shown = reading ? null : answer
  const ticked = rows.filter((row) => row.ticked)

  const change = (key: string, patch: Partial<Row>) => {
    setRows((was) => was.map((row) => (row.key === key ? { ...row, ...patch } : row)))
  }

  async function create() {
    if (ticked.length === 0) {
      showErrorToast("Tick at least one place to add.")
      return
    }
    if (ticked.some((row) => !row.title.trim())) {
      showErrorToast("Give every ticked place a name, or untick it.")
      return
    }
    let made: MadePlan | null = null
    const ok = await run(async () => {
      made = await createIdeas(
        tripId,
        ticked.map(({ title, typeId }) => ({ title: title.trim(), typeId }))
      )
      await onMade()
    })
    const result = made as MadePlan | null
    if (!ok || !result) return
    onClose()
  }

  return (
    <FormDialog open={open} dirty={open && answer !== null} busy={busy} onClose={onClose}>
      {(requestClose) => (
        <DialogContent variant="admin" className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Suggest Ideas</DialogTitle>
            <DialogDescription>
              AI suggests places to go that aren't on the trip yet. Untick or rename any; the rest go into Ideas.
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            {reading ? (
              <AiReading>Finding places.</AiReading>
            ) : reason ? (
              <AiRefused reason={reason} onAsk={suggest} />
            ) : shown ? (
              <Card size="sm">
                <CardContent className="grid gap-3">
                  <Label className="w-fit">
                    <Checkbox
                      checked={ticked.length === rows.length ? true : ticked.length ? "indeterminate" : false}
                      onCheckedChange={(on) => {
                        setRows((was) => was.map((row) => ({ ...row, ticked: on === true })))
                      }}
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
                      <ActivityTypeIcon type={row.typeId ? typesById.get(row.typeId) : null} />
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
            ) : null}
          </DialogBody>
          <DialogFooter>
            {shown ? (
              <Button type="button" variant="outline" className="sm:mr-auto" disabled={busy} onClick={suggest}>
                Ask again
              </Button>
            ) : null}
            <Button type="button" variant="outline" onClick={requestClose} disabled={busy}>
              Cancel
            </Button>
            {shown ? (
              <Button type="button" disabled={busy} onClick={() => void create()}>
                {busy ? <Loader2Icon className="size-4 animate-spin" /> : <SparklesIcon className="size-4" />}
                {ticked.length ? `Add ${places(ticked.length)} to Ideas` : "Add to Ideas"}
              </Button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      )}
    </FormDialog>
  )
}
