import * as React from "react"
import { PlusIcon, SettingsIcon, Trash2Icon } from "lucide-react"

import { CheckedField } from "@/components/pomodoro/flowfly/flowfly-forms"
import { FormButtons, QuestionDropdown } from "@/components/shared/clicked-dropdown"
import { DropdownView } from "@/components/shared/dropdown-view"
import type { ActionView } from "@/components/shared/record-footer"
import { Button } from "@/components/ui/button"
import { DatePicker } from "@/components/ui/date-picker"
import { ErrorRow } from "@/components/ui/error-row"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { LoadingRow } from "@/components/ui/loading-row"
import { Textarea } from "@/components/ui/textarea"
import { clearPomodoroFocusData } from "@/lib/api/pomodoro/admin"
import {
  addPomodoroMemberNote,
  deletePomodoroMemberNote,
  editPomodoroMemberNote,
  fixPomodoroStreakDay,
  getMemberWindowErrorMessage,
  type MemberWindow,
} from "@/lib/api/pomodoro/admin-members"
import { getSimulatedErrorMessage, loadSimulatedPersonality, saveSimulatedPersonality } from "@/lib/api/pomodoro/admin-simulated"
import { formatLongDay, formatShortDay } from "@/lib/format/calendar-day"
import { formatDateTime } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"
import { formatFocusTime } from "@/lib/pomodoro/focus-time"
import { PERSONALITY_MAX } from "@/lib/pomodoro/simulated-voice"
import { showErrorToast } from "@/lib/toast/error-toast"

/** The open member's forms and its notes. See `workspace/docs/admin-members.md`. */

type Refresh = () => Promise<unknown>

/** Puts one missed day back into their streak, with why. */
export function FixStreakView({ data, refresh, back, onLeave, onClose }: ActionView & { data: MemberWindow; refresh: Refresh }) {
  const [day, setDay] = React.useState<Date | undefined>(undefined)
  const [reason, setReason] = React.useState("")
  const [problem, setProblem] = React.useState<{ day: string | null; reason: string | null }>({ day: null, reason: null })
  const [run, busy] = useAsyncAction(getMemberWindowErrorMessage)
  const localDate = day ? toLocalDate(day) : null

  const save = () => {
    const wrong = {
      day: localDate ? null : "Pick the day to put back.",
      reason: reason.trim() ? null : "Say why. It goes in the record of who changed what.",
    }
    setProblem(wrong)
    if (!localDate || wrong.reason) return
    void run(async () => {
      await fixPomodoroStreakDay(data.person.id, localDate, reason.trim())
      await refresh()
      onClose()
    })
  }

  return (
    <DropdownView
      title="Fix a streak day"
      tip={`The day counts for their streak only. Their hours, the leaderboard and their badges do not change. They get a notice: "We restored ${localDate ? formatShortDay(localDate) : "that day"} to your streak."`}
      back={back}
      dirty={Boolean(day) || reason.trim() !== ""}
      busy={busy}
      onLeave={onLeave}
      onSubmit={save}
      footer={<FormButtons submitLabel="Put the day back" busy={busy} onCancel={onLeave} />}
    >
      <CheckedField
        label="Day to put back"
        hint={`Their own calendar day, in ${data.person.timezone}. Today there is ${formatLongDay(data.today)}.`}
        problem={problem.day}
      >
        {({ id }) => (
          <DatePicker
            id={id}
            value={day}
            placeholder="Pick a day"
            className="w-full"
            onChange={(next) => {
              setDay(next)
              setProblem((was) => ({ ...was, day: null }))
            }}
          />
        )}
      </CheckedField>
      <CheckedField label="Reason" problem={problem.reason}>
        {(field) => (
          <Input
            {...field}
            maxLength={200}
            value={reason}
            placeholder={`Outage, ${localDate ? formatShortDay(localDate) : "Oct 3"}`}
            onChange={(event) => {
              setReason(event.target.value)
              setProblem((was) => ({ ...was, reason: null }))
            }}
          />
        )}
      </CheckedField>
    </DropdownView>
  )
}

/** The picked calendar day as `YYYY-MM-DD`, read off the picker's own date. */
function toLocalDate(day: Date) {
  const pad = (value: number) => String(value).padStart(2, "0")
  return `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`
}

const TYPED_WORD = "DELETE"

/** Wipes their focus history. The one delete here that takes something a member shows off, so it asks for a word. */
export function DeleteFocusView({ data: { person, totals }, refresh, back, onLeave, onClose }: ActionView & { data: MemberWindow; refresh: Refresh }) {
  const [word, setWord] = React.useState("")
  const [problem, setProblem] = React.useState<string | null>(null)
  const [run, busy] = useAsyncAction(getMemberWindowErrorMessage)
  const wipe = () => {
    if (word.trim() !== TYPED_WORD) return setProblem(`Type ${TYPED_WORD} to confirm.`)
    void run(async () => {
      const { deleted } = await clearPomodoroFocusData([person.id])
      await refresh()
      onClose()
      if (!deleted.length) showErrorToast("Nothing was deleted. They had no focus data left.")
    })
  }
  return (
    <DropdownView
      title={`Delete ${person.name}'s focus data?`}
      back={back}
      busy={busy}
      onLeave={onLeave}
      onSubmit={wipe}
      footer={<FormButtons submitLabel="Delete focus data" destructive busy={busy} onCancel={onLeave} />}
    >
      <p className="text-sm text-muted-foreground">
        {`${totals.focusSessions.toLocaleString()} ${plural(totals.focusSessions, "session", "sessions")} and ${formatFocusTime(totals.focusSeconds)} of focus will be wiped. Their Stats, streak, leaderboard place, profile figures and share card all go back to zero. The account and its tasks, projects, rooms and earned badges stay. A timer still running is left alone. This can't be undone.`}
      </p>
      <CheckedField label={`Type ${TYPED_WORD} to confirm`} problem={problem}>
        {(field) => (
          <Input
            {...field}
            autoComplete="off"
            value={word}
            onChange={(event) => {
              setWord(event.target.value)
              setProblem(null)
            }}
          />
        )}
      </CheckedField>
    </DropdownView>
  )
}

/**
 * A made-up member's personality line (live activity task 03), added to the
 * style brief on Made-up members in the left ⋮, for every line it
 * says.
 */
export function MemberVoice({ userId }: { userId: string }) {
  const [draft, setDraft] = React.useState("")
  const read = useLoad(() => loadSimulatedPersonality(userId), getSimulatedErrorMessage, { keys: [userId], onLoad: setDraft })
  const [run, busy] = useAsyncAction(getSimulatedErrorMessage)
  const id = React.useId()
  if (read.error) return <ErrorRow message={read.error} onRetry={read.retry} />
  if (read.data === null) return <LoadingRow label="Loading the voice…" />
  return (
    <form
      className="grid grid-cols-[minmax(0,1fr)] gap-2"
      onSubmit={(event) => {
        event.preventDefault()
        void run(async () => setDraft(await saveSimulatedPersonality(userId, draft.trim())))
      }}
    >
      <FieldLabel htmlFor={id} hint="How this made-up member comes across in room chat, on top of the style brief.">
        Personality
      </FieldLabel>
      <Textarea id={id} rows={2} maxLength={PERSONALITY_MAX} value={draft} onChange={(event) => setDraft(event.target.value)} />
      <Button type="submit" variant="outline" className="justify-self-end" disabled={busy}>
        Save voice
      </Button>
    </form>
  )
}

export type NoteDrafts = {
  draft: string
  setDraft: (draft: string) => void
  editing: { id: string; body: string } | null
  setEditing: (editing: { id: string; body: string } | null) => void
}

/** Private notes about a member. What is typed is held by the record, so folding the card never loses it. */
export function MemberNotes({
  userId,
  notes,
  drafts: { draft, setDraft, editing, setEditing },
  refresh,
}: {
  userId: string
  notes: MemberWindow["notes"]
  drafts: NoteDrafts
  refresh: Refresh
}) {
  const [deleting, setDeleting] = React.useState<string | null>(null)
  const [problem, setProblem] = React.useState<{ new: string | null; edit: string | null }>({ new: null, edit: null })
  const [run, busy] = useAsyncAction(getMemberWindowErrorMessage)
  const change = (work: () => Promise<unknown>, after: () => void) =>
    void run(async () => {
      try {
        await work()
        after()
      } finally {
        await refresh()
      }
    })

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      {notes.length ? (
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-4">
          {notes.map((note) => (
            <li key={note.id} className="grid min-w-0 gap-1">
              {editing?.id === note.id ? (
                <form
                  className="grid grid-cols-[minmax(0,1fr)] gap-2"
                  onSubmit={(event) => {
                    event.preventDefault()
                    if (!editing.body.trim()) return setProblem({ new: null, edit: "A note can't be empty. Delete it instead." })
                    change(() => editPomodoroMemberNote(note.id, editing.body.trim()), () => setEditing(null))
                  }}
                >
                  <CheckedField label="Change the note" problem={problem.edit}>
                    {(field) => (
                      <Textarea
                        {...field}
                        rows={2}
                        maxLength={2000}
                        value={editing.body}
                        onChange={(event) => {
                          setEditing({ id: note.id, body: event.target.value })
                          setProblem({ new: null, edit: null })
                        }}
                      />
                    )}
                  </CheckedField>
                  <div className="flex justify-end gap-2">
                    <Button type="button" variant="outline" onClick={() => setEditing(null)} disabled={busy}>
                      Cancel
                    </Button>
                    <Button type="submit" disabled={busy}>
                      Save
                    </Button>
                  </div>
                </form>
              ) : (
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 text-sm wrap-anywhere whitespace-pre-wrap">{note.body}</p>
                  <div className="-mt-1.5 -mr-1.5 flex shrink-0">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Edit note"
                      disabled={busy}
                      onClick={() => setEditing({ id: note.id, body: note.body })}
                    >
                      <SettingsIcon />
                    </Button>
                    <Button type="button" variant="ghost" size="icon" aria-label="Delete note" disabled={busy} onClick={() => setDeleting(note.id)}>
                      <Trash2Icon />
                    </Button>
                  </div>
                </div>
              )}
              <span className="text-xs text-muted-foreground">
                {note.writtenBy ?? "A former admin"} · {formatDateTime(note.createdAt)}
                {note.updatedAt ? ` · edited by ${note.updatedBy ?? "a former admin"} ${formatDateTime(note.updatedAt)}` : ""}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      <form
        className="grid grid-cols-[minmax(0,1fr)] gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          if (!draft.trim()) return setProblem({ new: "Write the note first.", edit: null })
          change(() => addPomodoroMemberNote(userId, draft.trim()), () => setDraft(""))
        }}
      >
        <CheckedField label="New note" hint="Only admins see these. Every change is logged." problem={problem.new}>
          {(field) => (
            <Textarea
              {...field}
              rows={2}
              maxLength={2000}
              value={draft}
              onChange={(event) => {
                setDraft(event.target.value)
                setProblem({ new: null, edit: null })
              }}
            />
          )}
        </CheckedField>
        <Button type="submit" variant="outline" className="justify-self-end" disabled={busy}>
          <PlusIcon />
          Add note
        </Button>
      </form>
      <QuestionDropdown
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) setDeleting(null)
        }}
        title="Delete this note?"
        description="Every admin loses it. The record of who deleted it stays. This can't be undone."
        confirmLabel="Delete"
        destructive
        loading={busy}
        onConfirm={() => {
          if (deleting) change(() => deletePomodoroMemberNote(deleting), () => setDeleting(null))
        }}
      />
    </div>
  )
}
