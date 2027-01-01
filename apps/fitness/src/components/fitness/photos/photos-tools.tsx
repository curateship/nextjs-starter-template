import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import { Columns2Icon, PlusIcon } from "lucide-react"

import type { ProgramViewProps } from "@/components/fitness/dashboard/view-props"
import { runBin } from "@/components/fitness/move-to-bin"
import { LengthBox, WeightBox } from "@/components/fitness/number-box"
import { PHOTO_MEASUREMENTS } from "@/components/fitness/photos/measurements"
import { PickedMenu } from "@/components/fitness/picked-menu"
import { useRowPicks } from "@/components/fitness/row-picks"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { MassSelectButton, SelectedMenuRow } from "@/components/shared/mass-select"
import { NewRecordDropdown } from "@/components/shared/new-record-dropdown"
import { SearchToggle } from "@/components/shared/search-toggle"
import { Button } from "@/components/ui/button"
import { DatePicker } from "@/components/ui/date-picker"
import { FieldLabel } from "@/components/ui/field-label"
import { Textarea } from "@/components/ui/textarea"
import { changePhotoSession, type PhotoSession } from "@/lib/api/fitness/photos"
import { dayOfDate, formatDay, localDate, todayIn } from "@/lib/fitness/dates"
import { getFitnessErrorMessage } from "@/lib/fitness/errors"
import { HISTORY_FILTER_MAX } from "@/lib/fitness/history-filters"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * Photos' tools in the middle header: "2 selected" with Compare and Delete,
 * search by date or note, and Select. While two days are compared there is
 * only Stop comparing (Tyler, 1 Jan 2027, picks 18 and 75).
 */
export function PhotosTools({ page, search, go }: ProgramViewProps) {
  const picks = useRowPicks("photo days")
  if (page.viewData.view !== "photos") return null
  if (search.compare) {
    return (
      <DashboardToolbarButton type="button" variant="secondary" aria-label="Stop comparing" onClick={() => go({ compare: undefined })}>
        <Columns2Icon className="size-4" />
        <span className="@max-4xl:sr-only">Stop comparing</span>
      </DashboardToolbarButton>
    )
  }
  return (
    <>
      {picks.on ? (
        <PickedMenu
          picks={picks}
          onDelete={page.program.mine ? (ids) => runBin("bin", "photoDay", ids) : undefined}
        >
          <SelectedMenuRow
            onClick={() => {
              if (picks.ids.size !== 2) return showErrorToast("Tick two photo days to compare them.")
              go({ compare: [...picks.ids].join(",") })
              picks.setOn(false)
            }}
          >
            Compare
          </SelectedMenuRow>
        </PickedMenu>
      ) : null}
      <SearchToggle
        name="photo-search"
        label="Search photo days"
        placeholder="Search by date or note"
        value={search.find ?? ""}
        onChange={(value) => go({ find: value.trim() ? value.slice(0, HISTORY_FILTER_MAX) : undefined }, { replace: true })}
      />
      <MassSelectButton on={picks.on} onToggle={() => picks.setOn(!picks.on)} />
    </>
  )
}

type Draft = Omit<PhotoSession, "id" | "photos">

const emptyDay = (day: string): Draft => ({
  day,
  bodyweightKg: null,
  chestCm: null,
  waistCm: null,
  hipsCm: null,
  armCm: null,
  thighCm: null,
  note: "",
})

/**
 * "New photo day": its date, bodyweight and tape measurements. Its photos go in
 * once it is there. A date that has a photo day already opens that one, as
 * there is one a date (Tyler, 1 Jan 2027, pick 50). The photo day reminder's
 * link opens this with `new=photo-day`. Clicking away keeps what was typed.
 */
export function NewPhotoDay({ page, search, go }: ProgramViewProps) {
  const router = useRouter()
  const id = React.useId()
  const photos = page.viewData.view === "photos" ? page.viewData.photos : null
  const today = todayIn(photos?.preferences.timeZone)
  const [opened, setOpened] = React.useState(false)
  const [draft, setDraft] = React.useState(() => emptyDay(today))
  const [run, busy] = useAsyncAction(getFitnessErrorMessage)
  if (!photos || !page.program.mine) return null
  const { unit } = photos.preferences
  const taken = photos.sessions.find((session) => session.day === draft.day)
  const change = (next: Partial<Draft>) => setDraft((was) => ({ ...was, ...next }))

  const show = (open: string) => {
    setOpened(false)
    setDraft(emptyDay(today))
    go({ open, compare: undefined, find: undefined, new: undefined })
  }

  return (
    <NewRecordDropdown
      label="New photo day"
      open={opened || search.new === "photo-day"}
      onOpenChange={(open) => {
        setOpened(open)
        if (!open && search.new) go({ new: undefined }, { replace: true })
      }}
      submitLabel={taken ? "Open photo day" : "Create photo day"}
      busy={busy}
      onSubmit={() => {
        if (taken) return show(taken.id)
        if (draft.day > today) return showErrorToast("A photo day can't be in the future.")
        void run(async () => {
          const saved = await changePhotoSession({ action: "create", input: draft })
          await router.invalidate()
          if (saved) show(saved.id)
        })
      }}
      trigger={
        <Button type="button" variant="outline" className="@max-3xl:size-8 @max-3xl:px-0" aria-label="New photo day">
          <PlusIcon />
          <span className="@max-3xl:hidden">New photo day</span>
        </Button>
      }
    >
      <div className="grid gap-2">
        <FieldLabel htmlFor={`${id}-day`}>Date</FieldLabel>
        <DatePicker id={`${id}-day`} value={localDate(draft.day)} onChange={(picked) => change({ day: picked ? dayOfDate(picked) : today })} />
        {taken ? <p className="text-[13px] text-muted-foreground">You have a photo day on {formatDay(taken.day)}. Its numbers and photos are changed there.</p> : null}
      </div>
      {taken ? null : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-2">
              <FieldLabel htmlFor={`${id}-weight`}>Bodyweight</FieldLabel>
              <WeightBox id={`${id}-weight`} label="Bodyweight" labelled body valueKg={draft.bodyweightKg} unit={unit} onCommit={(bodyweightKg) => change({ bodyweightKg })} />
            </div>
            {PHOTO_MEASUREMENTS.map(({ key, label }) => (
              <div key={key} className="grid gap-2">
                <FieldLabel htmlFor={`${id}-${key}`}>{label}</FieldLabel>
                <LengthBox id={`${id}-${key}`} label={label} labelled unit={unit} valueCm={draft[key]} onCommit={(value) => change({ [key]: value })} />
              </div>
            ))}
          </div>
          <div className="grid gap-2">
            <FieldLabel htmlFor={`${id}-note`}>Note</FieldLabel>
            <Textarea id={`${id}-note`} rows={1} maxLength={1000} placeholder="Morning, before breakfast" value={draft.note} onChange={(event) => change({ note: event.target.value })} />
          </div>
        </>
      )}
    </NewRecordDropdown>
  )
}
