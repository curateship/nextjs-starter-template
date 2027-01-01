import { useNavigate, useRouter } from "@tanstack/react-router"

import { NewQuestion, NewRecord, NewText } from "@/components/shared/three-panel/new-record"
import { DatePicker } from "@/components/ui/date-picker"
import { Input } from "@/components/ui/input"
import { getEventErrorMessage, saveNewEvent } from "@/lib/api/events/events"
import { EVENT_TITLE_MAX } from "@/lib/events/field-lengths"
import { dayForPicker, dayFromPicker } from "@/lib/events/picker-day"

const EMPTY = { title: "", day: "", time: "" }

/** New event: the title, the day and the start time, the three an event can't be saved without. It is a draft, and opens on the right for the rest. */
export function NewEventDropdown({ left }: { left?: boolean }) {
  const router = useRouter()
  const navigate = useNavigate()
  return (
    <NewRecord
      noun="event"
      left={left}
      empty={EMPTY}
      missing={({ title, day, time }) => ({
        title: title.trim() ? undefined : "Give the event a title.",
        day: day ? undefined : "Pick the day it starts.",
        time: time ? undefined : "Pick the time it starts.",
      })}
      describeError={getEventErrorMessage}
      create={({ title, day, time }) => saveNewEvent({ title: title.trim(), when: { startDate: day, startTime: time } })}
      onCreated={async (made) => {
        await router.invalidate()
        // A new event is a draft, so it opens under Draft.
        await navigate({ to: "/admin/events", search: { tab: "draft", open: made.id } })
      }}
    >
      {(form) => (
        <>
          <NewText form={form} name="title" label="Title" max={EVENT_TITLE_MAX} example="Jazz on the patio" autoFocus />
          <NewQuestion form={form} name="day" label="Day" hint="It starts as a draft, so nothing is public yet.">
            <DatePicker
              id={form.id("day")}
              value={dayForPicker(form.values.day)}
              aria-invalid={Boolean(form.problem("day"))}
              onChange={(date) => form.set({ day: dayFromPicker(date) })}
            />
          </NewQuestion>
          <NewQuestion form={form} name="time" label="Starts">
            <Input {...form.box("time")} type="time" value={form.values.time} onChange={(event) => form.set({ time: event.target.value })} />
          </NewQuestion>
        </>
      )}
    </NewRecord>
  )
}
