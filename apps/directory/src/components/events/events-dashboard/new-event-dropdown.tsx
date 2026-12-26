import * as React from "react"
import { useNavigate, useRouter } from "@tanstack/react-router"
import { PlusIcon } from "lucide-react"

import { CharacterCount } from "@/components/shared/character-count"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { NewRecordDropdown } from "@/components/shared/new-record-dropdown"
import { Button } from "@/components/ui/button"
import { DatePicker } from "@/components/ui/date-picker"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { getEventErrorMessage, saveNewEvent } from "@/lib/api/events/events"
import { EVENT_TITLE_MAX } from "@/lib/events/field-lengths"
import { dayForPicker, dayFromPicker } from "@/lib/events/picker-day"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { BoxProblem } from "@/components/shared/box-problem"
import { useNeededBoxes } from "@/lib/hooks/use-needed-boxes"

/**
 * New event, as a dropdown form under its button, as every New … on the
 * shell's dashboards is, and as New listing is on the Listings dashboard.
 * The title, the day and the start time, the three an event cannot be saved
 * without: the new event, a draft, then opens on the right, where everything
 * else about it is written and saves itself.
 *
 * Two buttons open it: the Events row's New event, and the + in the left
 * page's header (`left`).
 */
export function NewEventDropdown({ left = false }: { left?: boolean }) {
  const router = useRouter()
  const navigate = useNavigate()
  const [open, setOpen] = React.useState(false)
  const [title, setTitle] = React.useState("")
  const [startDate, setStartDate] = React.useState("")
  const [startTime, setStartTime] = React.useState("")
  const [run, saving] = useAsyncAction(getEventErrorMessage)

  const needed = useNeededBoxes({
    "new-event-title": title.trim() ? undefined : "Give the event a title.",
    "new-event-day": startDate ? undefined : "Pick the day it starts.",
    "new-event-time": startTime ? undefined : "Pick the time it starts.",
  })

  const submit = () => {
    if (needed.refused()) return
    void run(async () => {
      const made = await saveNewEvent({ title: title.trim(), when: { startDate, startTime } })
      setTitle("")
      setStartDate("")
      setStartTime("")
      needed.startAgain()
      setOpen(false)
      await router.invalidate()
      // A new event is a draft, so it opens under Draft.
      await navigate({ to: "/admin/events", search: { tab: "draft", open: made.id } })
    })
  }

  return (
    <NewRecordDropdown
      label="New event"
      open={open}
      onOpenChange={(next) => {
        needed.startAgain()
        setOpen(next)
      }}
      submitLabel="Create event"
      busy={saving}
      onSubmit={submit}
      align={left ? "start" : "end"}
      trigger={
        left ? (
          <Button type="button" variant="ghost" size="icon" aria-label="New event" className="shrink-0">
            <PlusIcon className="size-4" />
          </Button>
        ) : (
          <DashboardToolbarButton type="button" aria-label="New event">
            <PlusIcon className="size-4" />
            <span className="@max-3xl:sr-only">New event</span>
          </DashboardToolbarButton>
        )
      }
    >
      <div className="grid gap-2">
        <div className="flex items-center justify-between gap-2">
          <FieldLabel htmlFor="new-event-title">Title</FieldLabel>
          <CharacterCount value={title} max={EVENT_TITLE_MAX} />
        </div>
        <Input
          id="new-event-title"
          autoFocus
          value={title}
          maxLength={EVENT_TITLE_MAX}
          disabled={saving}
          {...needed.mark("new-event-title")}
          onChange={(event) => setTitle(event.target.value)}
        />
        <BoxProblem id="new-event-title" words={needed.words("new-event-title")} />
      </div>
      <div className="grid gap-2">
        <FieldLabel htmlFor="new-event-day" hint="It starts as a draft, so nothing is public yet.">
          Day
        </FieldLabel>
        <DatePicker
          id="new-event-day"
          value={dayForPicker(startDate)}
          aria-invalid={Boolean(needed.words("new-event-day"))}
          onChange={(date) => setStartDate(dayFromPicker(date))}
        />
        <BoxProblem id="new-event-day" words={needed.words("new-event-day")} />
      </div>
      <div className="grid gap-2">
        <FieldLabel htmlFor="new-event-time">Starts</FieldLabel>
        <Input
          id="new-event-time"
          type="time"
          value={startTime}
          disabled={saving}
          {...needed.mark("new-event-time")}
          onChange={(event) => setStartTime(event.target.value)}
        />
        <BoxProblem id="new-event-time" words={needed.words("new-event-time")} />
      </div>
    </NewRecordDropdown>
  )
}
