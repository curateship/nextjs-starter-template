import * as React from "react"
import { CopyIcon } from "lucide-react"

import { useProgramAction } from "@/components/fitness/program/use-program-action"
import { FormButtons } from "@/components/shared/clicked-dropdown"
import { DropdownView } from "@/components/shared/dropdown-view"
import { ImageUpload } from "@/components/shared/image-upload"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { DatePicker } from "@/components/ui/date-picker"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { changeProgram } from "@/lib/api/fitness/programs"
import { dayOfDate, localDate, type Day } from "@/lib/fitness/dates"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * What a program's settings ask, one view each. The program's own ⋮ and the
 * open program on the Programs list draw the same ones (Tyler, 1 Jan 2027,
 * pick 1).
 */

/** `onClose` shuts the whole dropdown. Left out, leaving the view is all there is. */
type View = { back?: boolean; onLeave: () => void; onClose?: () => void }

const PAUSE_REASONS = [
  { id: "holiday", label: "Holiday" },
  { id: "injury", label: "Injury" },
  { id: "other", label: "Something else" },
] as const
type PauseReason = (typeof PAUSE_REASONS)[number]["id"]

/** The round picture beside the program's name, from the person's own uploads. */
export function PictureView({ program, back, onLeave }: View & { program: { id: string; avatarUrl: string | null; archived: boolean } }) {
  const [act, busy] = useProgramAction()
  return (
    <DropdownView title="Picture" back={back} onLeave={onLeave}>
      <ImageUpload
        label="Picture"
        showLabel={false}
        value={program.avatarUrl ?? ""}
        aspect="square"
        emptyLabel="Add a picture"
        className="max-w-28"
        disabled={program.archived || busy}
        onChange={(url) => void act(() => changeProgram({ action: "picture", programId: program.id, avatarUrl: url || null }))}
      />
    </DropdownView>
  )
}

/** Pause a program: from when, until when, and why. */
export function PauseView({ programId, today, back, onLeave, onClose = onLeave }: View & { programId: string; today: Day }) {
  const [act, busy] = useProgramAction()
  const [fromDay, setFromDay] = React.useState(today)
  const [untilDay, setUntilDay] = React.useState<string | null>(null)
  const [untilResume, setUntilResume] = React.useState(true)
  const [reason, setReason] = React.useState<PauseReason>("holiday")
  const id = React.useId()

  async function save() {
    if (!untilResume && !untilDay) {
      showErrorToast("Pick the day the pause ends, or tick Until I resume.")
      return
    }
    const input = { fromDay, untilDay: untilResume ? null : untilDay, reason }
    if (await act(() => changeProgram({ action: "pause", programId: programId, ...input }))) onClose()
  }

  return (
    <DropdownView
      title="Pause program"
      back={back}
      tip="Planned days inside the pause leave the calendar and the plan carries on after it. No missed days, no reminders, and your weights stay where they are."
      dirty={fromDay !== today || untilDay !== null || !untilResume || reason !== "holiday"}
      busy={busy}
      onLeave={onLeave}
      onSubmit={() => void save()}
      footer={<FormButtons submitLabel="Pause program" busy={busy} onCancel={onClose} />}
    >
      <div className="grid gap-2">
        <Label htmlFor={`${id}-from`}>From</Label>
        <DatePicker id={`${id}-from`} value={localDate(fromDay)} onChange={(date) => date && setFromDay(dayOfDate(date))} />
      </div>
      <div className="flex items-center gap-2">
        <Checkbox id={`${id}-resume`} checked={untilResume} onCheckedChange={(checked) => setUntilResume(checked === true)} />
        <Label htmlFor={`${id}-resume`}>Until I resume</Label>
      </div>
      {untilResume ? null : (
        <div className="grid gap-2">
          <Label htmlFor={`${id}-until`}>Until</Label>
          <DatePicker
            id={`${id}-until`}
            value={untilDay ? localDate(untilDay) : undefined}
            onChange={(date) => setUntilDay(date ? dayOfDate(date) : null)}
          />
        </div>
      )}
      <div className="grid gap-2">
        <Label htmlFor={`${id}-why`}>Why</Label>
        <Select value={reason} onValueChange={(value) => setReason(value as PauseReason)}>
          <SelectTrigger id={`${id}-why`}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PAUSE_REASONS.map((entry) => (
              <SelectItem key={entry.id} value={entry.id}>
                {entry.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </DropdownView>
  )
}

/** The switch for a program's public page, and its address to copy. */
export function ShareView({ programId, shareCode, back, onLeave }: View & { programId: string; shareCode: string | null }) {
  const [act, busy] = useProgramAction()
  const switchId = React.useId()
  const address = shareCode ? `${window.location.origin}/r/${shareCode}` : null
  return (
    <DropdownView
      title="Share"
      back={back}
      tip="Anyone with the link sees this program's days, exercises, sets, reps and rest, and can copy it into their own account. They never see your name, weights, workouts or photos."
      onLeave={onLeave}
    >
      <div className="flex items-center justify-between gap-4">
        <FieldLabel htmlFor={switchId} hint="Switching it off stops the link working straight away.">
          Share as a public page
        </FieldLabel>
        <Switch
          id={switchId}
          checked={Boolean(shareCode)}
          disabled={busy}
          onCheckedChange={(shared) => void act(() => changeProgram({ action: "share", programId, shared }))}
        />
      </div>
      {address ? (
        <div className="flex gap-2">
          <Input readOnly value={address} aria-label="Public address" />
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              void navigator.clipboard
                .writeText(address)
                .catch(() => showErrorToast("The link couldn't be copied. Select it and copy it by hand."))
            }
          >
            <CopyIcon />
            Copy
          </Button>
        </div>
      ) : null}
    </DropdownView>
  )
}
