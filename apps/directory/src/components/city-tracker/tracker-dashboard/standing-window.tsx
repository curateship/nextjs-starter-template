import * as React from "react"

import { DATE_QUESTIONS } from "@/components/city-tracker/tracker-dashboard/new-place-dropdown"
import { TrackerDateFields } from "@/components/city-tracker/tracker-date-fields"
import { BoxProblem } from "@/components/shared/box-problem"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { FieldLabel } from "@/components/ui/field-label"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { HandStep, StandingChange } from "@/lib/api/city-tracker/places"
import type { TrackerDate } from "@/lib/city-tracker/tracker-date"
import {
  isUpcoming,
  readTrackerStage,
  readTrackerStatus,
  TRACKER_STAGE_LABELS,
  TRACKER_STAGE_START,
  TRACKER_STAGES,
  TRACKER_STATUS_LABELS,
  TRACKER_STATUSES,
  type TrackerStage,
  type TrackerStanding,
  type TrackerStatus,
} from "@/lib/city-tracker/tracker-fields"
import type { TrackerStep } from "@/lib/city-tracker/tracker-timeline"
import { useNeededBoxes } from "@/lib/hooks/use-needed-boxes"

/**
 * The small window a change of status asks its date in, "When did it open?"
 * (task city-tracker/01, Part 3). The same window puts a date right, for the
 * status the place has already.
 */
export function StandingWindow({
  to,
  place,
  today,
  busy,
  onClose,
  onSave,
}: {
  to: TrackerStatus
  place: TrackerStanding
  today: string
  busy: boolean
  onClose: () => void
  onSave: (change: StandingChange) => void
}) {
  const moves = to !== place.status
  // An expected opening is kept from Opening soon to Under construction. An opening or a closing starts at today.
  const start = !moves || (isUpcoming({ status: to }) && isUpcoming(place)) ? place.date : null
  const starts = start ?? (moves && !isUpcoming({ status: to }) ? ({ start: today, exact: "day" } as const) : null)
  const [date, setDate] = React.useState<TrackerDate | null | undefined>(starts)
  const [stage, setStage] = React.useState<TrackerStage>(place.stage ?? TRACKER_STAGE_START)
  const [cancelled, setCancelled] = React.useState(place.cancelled)
  const canCancel = to === "closed" && (isUpcoming(place) || place.cancelled)
  const needed = useNeededBoxes({ "standing-date": date === undefined ? "Finish the date." : undefined })
  const { ask, none } = DATE_QUESTIONS[to]
  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent variant="admin" className="sm:max-w-md">
        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            if (needed.refused()) return
            onSave({
              ...(moves ? { status: to } : {}),
              ...(to === "building" && moves ? { stage } : {}),
              ...(canCancel ? { cancelled } : {}),
              date,
            })
          }}
        >
          <DialogHeader>
            <DialogTitle>{canCancel && cancelled ? "When was it cancelled?" : ask}</DialogTitle>
            <DialogDescription>
              {moves
                ? `The status becomes ${TRACKER_STATUS_LABELS[to]}, and the timeline gets a step.`
                : isUpcoming(place)
                  ? "A move to a later date shows on its page."
                  : "This puts the date right on the timeline too."}
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <Card size="sm">
              <CardContent className="grid gap-4">
                <div className="grid gap-2">
                  <FieldLabel htmlFor="standing-date" hint="As exact as you know: a day, a month, a season or a year.">
                    Date
                  </FieldLabel>
                  <TrackerDateFields
                    id="standing-date"
                    value={starts}
                    today={today}
                    none={none}
                    disabled={busy}
                    invalid={Boolean(needed.words("standing-date"))}
                    onChange={setDate}
                  />
                  <BoxProblem id="standing-date" words={needed.words("standing-date")} />
                </div>
                {to === "building" && moves ? <StageField value={stage} disabled={busy} onChange={setStage} /> : null}
                {canCancel ? (
                  <CancelledField checked={cancelled} disabled={busy} onChange={setCancelled} />
                ) : null}
              </CardContent>
            </Card>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              Save changes
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function StageField({ value, disabled, onChange }: { value: TrackerStage; disabled: boolean; onChange: (stage: TrackerStage) => void }) {
  return (
    <div className="grid gap-2">
      <FieldLabel htmlFor="standing-stage">Stage</FieldLabel>
      <Select value={value} disabled={disabled} onValueChange={(next) => onChange(readTrackerStage(next) ?? TRACKER_STAGE_START)}>
        <SelectTrigger id="standing-stage" className="w-fit">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {TRACKER_STAGES.map((stage) => (
            <SelectItem key={stage} value={stage}>
              {TRACKER_STAGE_LABELS[stage]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

function CancelledField({ checked, disabled, onChange }: { checked: boolean; disabled: boolean; onChange: (cancelled: boolean) => void }) {
  return (
    <div className="flex items-center gap-2">
      <Checkbox id="standing-cancelled" checked={checked} disabled={disabled} onCheckedChange={(next) => onChange(next === true)} />
      <Label htmlFor="standing-cancelled">It never opened, so it reads Cancelled</Label>
    </div>
  )
}

/** Adds a step from before the site knew the place, or changes one (Part 4). */
export function StepWindow({
  step,
  today,
  busy,
  onClose,
  onSave,
  onDelete,
}: {
  /** Null for a new one. */
  step: TrackerStep | null
  today: string
  busy: boolean
  onClose: () => void
  onSave: (step: HandStep) => void
  onDelete: () => void
}) {
  const [status, setStatus] = React.useState<TrackerStatus>(step?.status ?? "open")
  const [stage, setStage] = React.useState<TrackerStage>(step?.stage ?? TRACKER_STAGE_START)
  const [cancelled, setCancelled] = React.useState(step?.cancelled ?? false)
  const starts = step?.happened ?? ({ start: today, exact: "day" } as const)
  const [happened, setHappened] = React.useState<TrackerDate | null | undefined>(starts)
  const needed = useNeededBoxes({ "step-date": happened ? undefined : "Finish the date." })
  // The site wrote the others down itself, so only their day can be put right.
  const typed = !step || step.byHand
  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent variant="admin" className="sm:max-w-md">
        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            if (needed.refused() || !happened) return
            onSave({ status, stage: status === "building" ? stage : null, cancelled: status === "closed" && cancelled, happened })
          }}
        >
          <DialogHeader>
            <DialogTitle>{step ? "Change this step" : "Add a step"}</DialogTitle>
            <DialogDescription>
              {typed ? "Something that happened to this place, such as the day it first opened." : "The site wrote this step down. Its date can be put right."}
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <Card size="sm">
              <CardContent className="grid gap-4">
                {typed ? (
                  <div className="grid gap-2">
                    <FieldLabel htmlFor="step-status">What happened</FieldLabel>
                    <Select value={status} disabled={busy} onValueChange={(next) => setStatus(readTrackerStatus(next) ?? "open")}>
                      <SelectTrigger id="step-status" className="w-fit">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {TRACKER_STATUSES.map((each) => (
                          <SelectItem key={each} value={each}>
                            {each === "open" ? "Opened" : each === "soon" ? "Announced as opening soon" : TRACKER_STATUS_LABELS[each]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ) : null}
                {typed && status === "building" ? <StageField value={stage} disabled={busy} onChange={setStage} /> : null}
                {typed && status === "closed" ? <CancelledField checked={cancelled} disabled={busy} onChange={setCancelled} /> : null}
                <div className="grid gap-2">
                  <FieldLabel htmlFor="step-date">When</FieldLabel>
                  <TrackerDateFields
                    id="step-date"
                    value={starts}
                    today={today}
                    disabled={busy}
                    invalid={Boolean(needed.words("step-date"))}
                    onChange={setHappened}
                  />
                  <BoxProblem id="step-date" words={needed.words("step-date")} />
                </div>
              </CardContent>
            </Card>
          </DialogBody>
          <DialogFooter>
            {step ? (
              <Button type="button" variant="destructive" className="mr-auto" disabled={busy} onClick={onDelete}>
                Delete
              </Button>
            ) : null}
            <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {step ? "Save changes" : "Add step"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
