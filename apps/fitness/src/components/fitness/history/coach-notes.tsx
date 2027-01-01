import * as React from "react"
import { Loader2Icon, MessageSquareIcon, MessageSquarePlusIcon, Trash2Icon } from "lucide-react"

import { ActionsMenu } from "@/components/fitness/actions-menu"
import { NoteInPlace } from "@/components/fitness/note-in-place"
import { ActionQuestion } from "@/components/shared/action-question"
import { PanelCard } from "@/components/shared/panel-card"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { changeCoachNote, type CoachNote } from "@/lib/api/fitness/coaching"
import { FITNESS_ERRORS, getFitnessErrorMessage } from "@/lib/fitness/errors"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { showErrorToast } from "@/lib/toast/error-toast"

/** The most a note holds, as the server has it. */
const NOTE_MAX = 1000

/**
 * Coach notes on a finished workout in History (Tyler, 21 Oct 2026: "The
 * workout and each lift"). The person reads them; a coach they said yes to
 * writes, changes and deletes their own. They go one way: there are no
 * replies.
 */

type Notes = {
  notes: CoachNote[]
  canNote: boolean
  finished: boolean
  workoutId: string
  onChange: (notes: CoachNote[]) => void
}

/** The card under the workout's summary: the notes on the whole workout, and a coach's box to write one. */
export function WorkoutCoachNotes({ notes, canNote, finished, workoutId, onChange }: Notes) {
  const whole = notes.filter((note) => note.position === null)
  const own = whole.find((note) => note.mine) ?? null
  if (whole.length === 0 && !canNote) return null
  return (
    <PanelCard icon={<MessageSquareIcon />} storageId="fitness-history-coach-notes" title="Coach notes" meta={whole.length || undefined}>
      <ul className="grid gap-2 empty:hidden">
        {whole
          .filter((note) => !note.mine || !canNote)
          .map((note) => (
            <NoteLine key={note.id} note={note} />
          ))}
      </ul>
      {canNote ? (
        finished ? (
          <NoteEditor
            label="Your note on this workout"
            note={own}
            workoutId={workoutId}
            position={null}
            onChange={onChange}
          />
        ) : (
          <p className="text-[13px] text-muted-foreground">A note can go on the workout once it's finished.</p>
        )
      ) : null}
    </PanelCard>
  )
}

/** Under one lift in the Lifts card: its coach notes, and for a coach a button to write one. */
export function LiftCoachNotes({
  notes,
  canNote,
  finished,
  workoutId,
  position,
  liftName,
  onChange,
}: Notes & { position: number; liftName: string }) {
  const mine = notes.filter((note) => note.position === position)
  const own = mine.find((note) => note.mine) ?? null
  const [writing, setWriting] = React.useState(false)
  const others = mine.filter((note) => !note.mine || !canNote)
  return (
    <>
      {others.length ? (
        <ul className="grid gap-2">
          {others.map((note) => (
            <NoteLine key={note.id} note={note} />
          ))}
        </ul>
      ) : null}
      {canNote && finished ? (
        own || writing ? (
          <NoteEditor
            label={`Your note on ${liftName}`}
            note={own}
            workoutId={workoutId}
            position={position}
            onChange={onChange}
            onDone={() => setWriting(false)}
          />
        ) : (
          <Button type="button" variant="ghost" size="sm" className="justify-self-start" onClick={() => setWriting(true)}>
            <MessageSquarePlusIcon />
            Note on this exercise
          </Button>
        )
      ) : null}
    </>
  )
}

function NoteLine({ note }: { note: CoachNote }) {
  return (
    <li className="rounded-md bg-muted/60 px-2.5 py-2 text-[13px]">
      <span className="font-medium">{note.coachName}: </span>
      <span className="whitespace-pre-line">{note.text}</span>
    </li>
  )
}

/**
 * A coach's own note. A click on it changes its words in place, and emptied it
 * goes back to its old ones; Delete is in its ⋮ (Tyler, 1 Jan 2027, pick 90).
 * With none yet it is a box and Save note, as the person hears of a new one.
 */
function NoteEditor({
  label,
  note,
  workoutId,
  position,
  onChange,
  onDone,
}: {
  label: string
  note: CoachNote | null
  workoutId: string
  position: number | null
  onChange: (notes: CoachNote[]) => void
  onDone?: () => void
}) {
  const id = React.useId()
  const [writing, setWriting] = React.useState(false)
  const [text, setText] = React.useState("")
  const [invalid, setInvalid] = React.useState(false)
  const [run, busy] = useAsyncAction(getFitnessErrorMessage)
  const save = (words: string) =>
    run(async () => {
      onChange(await changeCoachNote({ action: "save", workoutId, position, text: words }))
    })

  if (note) {
    return (
      <div className="flex items-start gap-1 rounded-md bg-muted/60 py-1 pr-1 pl-2.5 text-[13px]">
        <span className="py-1 font-medium">You:</span>
        <div className="min-w-0 flex-1 py-1">
          <NoteInPlace
            keepsWords
            label={label}
            note={note.text}
            maxLength={NOTE_MAX}
            writing={writing}
            onWriting={setWriting}
            onSave={save}
            className="text-[13px] text-foreground"
          />
        </div>
        <ActionsMenu
          label={`More for ${label.toLowerCase()}`}
          size="icon-sm"
          busy={busy}
          actions={[
            {
              tick: "delete",
              label: "Delete",
              icon: Trash2Icon,
              destructive: true,
              view: (dropdown) => (
                <ActionQuestion
                  {...dropdown}
                  title="Delete your note?"
                  description="It goes from their History. The notice they already got stays in their bell."
                  confirmLabel="Delete note"
                  destructive
                  describeError={getFitnessErrorMessage}
                  work={async () => {
                    onChange(await changeCoachNote({ action: "delete", workoutId, noteId: note.id }))
                    onDone?.()
                  }}
                />
              ),
            },
          ]}
        />
      </div>
    )
  }

  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Textarea
        id={id}
        rows={1}
        maxLength={NOTE_MAX}
        placeholder="Good depth on every set. Add 2.5 kg next week."
        aria-invalid={invalid || undefined}
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <div className="flex justify-end gap-2">
        {onDone ? (
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={onDone}>
            Cancel
          </Button>
        ) : null}
        <Button
          type="button"
          size="sm"
          disabled={busy}
          onClick={() => {
            if (!text.trim()) {
              setInvalid(true)
              return showErrorToast(FITNESS_ERRORS.noteNeeded)
            }
            setInvalid(false)
            void save(text).then((done) => done && onDone?.())
          }}
        >
          {busy ? <Loader2Icon className="animate-spin" /> : null}
          Save note
        </Button>
      </div>
    </div>
  )
}
