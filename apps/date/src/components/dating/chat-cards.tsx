import * as React from "react"
import { CalendarPlusIcon, CheckIcon, Loader2Icon, PlusIcon, RefreshCwIcon, ScrollTextIcon, Undo2Icon, XIcon } from "lucide-react"

import { PanelCard } from "@/components/shared/panel-card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import type { MatchDetail } from "@/lib/api/dating/dashboard"
import { mapLink } from "@/lib/dating/chat-words"
import { asksHowItWent } from "@/lib/dating/leads"
import { DATE_OUTCOMES, DATE_OUTCOME_WORDS, appName, type DateOutcome } from "@/lib/dating/options"
import { focusRing } from "@/lib/layout/focus-ring"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

import { DatingPicture } from "./picture"
import type { OpenPicture } from "./picture-dialog"
import { dateTimeWords, planDateWords, whenWords } from "./words"

function Line({ children }: { children: React.ReactNode }) {
  return <p className="text-sm leading-relaxed text-muted-foreground">{children}</p>
}

/** The box a fact or a joke is changed in. Escape shuts it with the words as they were. */
function TagForm({ label, text, busy, placeholder, onText, onSave, onStop }: { label: string; text: string; busy: boolean; placeholder?: string; onText: (text: string) => void; onSave: () => void; onStop: () => void }) {
  return (
    <form
      className="flex items-center gap-1"
      onSubmit={(event) => {
        event.preventDefault()
        onSave()
      }}
    >
      <Input
        aria-label={label}
        value={text}
        maxLength={200}
        autoFocus
        placeholder={placeholder}
        onChange={(event) => onText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Escape") return
          // The box's own Escape: the panel and the list behind it never hear it.
          event.stopPropagation()
          onStop()
        }}
      />
      <Button type="submit" variant="ghost" size="icon-sm" aria-label="Save it" disabled={busy}>
        {busy ? <Loader2Icon className="animate-spin" /> : <CheckIcon />}
      </Button>
      <Button type="button" variant="ghost" size="icon-sm" aria-label="Stop changing it" onClick={onStop}>
        <XIcon />
      </Button>
    </form>
  )
}

/** A fact or a joke as a small tag: a click changes it, its × deletes it. */
function Tag({ text, from, deleting, deleteLabel, onChange, onDelete }: { text: string; from?: string | null; deleting: boolean; deleteLabel: string; onChange: () => void; onDelete: () => void }) {
  return (
    <li className="max-w-full min-w-0">
      <Badge variant="secondary" className="h-auto max-w-full items-start gap-0 py-0 pr-0 font-normal whitespace-normal">
        <button type="button" className="my-auto line-clamp-2 min-w-0 py-0.5 text-left break-words" aria-label={`Change "${text}"${from ? `, from ${from}` : ""}`} onClick={onChange}>
          {text}
        </button>
        <button
          type="button"
          // 24 by 24 to click, whatever the size of the ×.
          className={cn("flex size-6 shrink-0 items-center justify-center rounded-sm text-muted-foreground hover:text-foreground", focusRing)}
          aria-label={deleteLabel}
          disabled={deleting}
          onClick={onDelete}
        >
          {deleting ? <Loader2Icon className="size-3 animate-spin" /> : <XIcon className="size-3" />}
        </button>
      </Badge>
    </li>
  )
}

export type DeletedFact = {
  /** The chat the fact is from. */
  matchId: string
  id: string
  text: string
  /** Its place among the tags, which its "Deleted" keeps. */
  place: number
}

/**
 * What they told you (part 2 of "features/01-chats-and-replies"), as small
 * tags under the profile's lines (task "features/05-dashboard-layout", part
 * 12). Clicking a tag changes it, its × deletes it, and Add a fact adds one.
 * A deleted one says "Deleted" in its own place, with Undo, until another lead
 * is opened (`deleted`, kept by the panel, since this goes with its tab).
 * Escape shuts the box with the tag as it was. A tag wraps onto a second
 * line before it is cut, since a click changes it and so cannot be the way
 * to read it. A fact the member wrote or changed is theirs, and the AI never
 * touches it. For a person on two apps the tags hold what they said in both
 * chats, each kept with its own chat, and Add a fact adds to the one showing.
 */
export function FactTags({
  match,
  deleted,
  onSave,
  onDelete,
  onRestore,
}: {
  match: MatchDetail
  /** The facts deleted here since the lead was opened. */
  deleted: DeletedFact[]
  /** Resolves true once saved, in the chat the fact is from. `factId` null adds one. */
  onSave: (matchId: string, factId: string | null, text: string) => Promise<boolean>
  onDelete: (fact: DeletedFact) => Promise<boolean>
  /** Undo: resolves true once the fact is back. */
  onRestore: (fact: DeletedFact) => Promise<boolean>
}) {
  const facts = [
    ...match.facts.map((fact) => ({ ...fact, matchId: match.id, from: null as string | null })),
    ...match.otherFacts.flatMap((chat) => chat.facts.map((fact) => ({ ...fact, matchId: chat.matchId, from: appName(chat.app) }))),
  ]
  // One the reload has not caught up with yet is drawn once, as deleted.
  const tags: Array<(typeof facts)[number] | DeletedFact> = facts.filter((fact) => !deleted.some((gone) => gone.id === fact.id))
  for (const gone of [...deleted].sort((a, b) => a.place - b.place)) tags.splice(gone.place, 0, gone)
  // The fact being changed, "new" while one is being added, or null.
  const [editing, setEditing] = React.useState<string | null>(null)
  const [text, setText] = React.useState("")
  const [busy, setBusy] = React.useState<string | null>(null)

  async function run(key: string, work: () => Promise<boolean>) {
    setBusy(key)
    try {
      return await work()
    } finally {
      setBusy(null)
    }
  }

  const form = (matchId: string, factId: string | null) => (
    <TagForm
      label={factId ? "The fact" : "A new fact"}
      text={text}
      busy={busy === (factId ?? "new")}
      placeholder="Has a dog called Biscuit"
      onText={setText}
      onSave={() => void run(factId ?? "new", () => onSave(matchId, factId, text)).then((ok) => ok && setEditing(null))}
      onStop={() => setEditing(null)}
    />
  )

  return (
    // One column that may shrink, so a long fact wraps rather than pushing the panel sideways.
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2">
      <p className="text-xs font-medium text-muted-foreground">What they told you</p>
      {editing && editing !== "new" ? form(facts.find((fact) => fact.id === editing)?.matchId ?? match.id, editing) : null}
      <ul className="flex flex-wrap gap-1.5">
        {tags.map((fact, place) =>
          "place" in fact ? (
            <li key={fact.id}>
              <Badge variant="outline" className="h-auto gap-1 py-0 pr-0 font-normal text-muted-foreground">
                Deleted
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  aria-label={`Undo, and bring back "${fact.text}"`}
                  disabled={busy === `restore:${fact.id}`}
                  onClick={() => void run(`restore:${fact.id}`, () => onRestore(fact))}
                >
                  {busy === `restore:${fact.id}` ? <Loader2Icon className="animate-spin" /> : <Undo2Icon />}
                  Undo
                </Button>
              </Badge>
            </li>
          ) : editing === fact.id ? null : (
            <Tag
              key={fact.id}
              text={fact.text}
              from={fact.from}
              deleting={busy === `delete:${fact.id}`}
              deleteLabel={`Delete "${fact.text}". The AI will not add it back.`}
              onChange={() => {
                setEditing(fact.id)
                setText(fact.text)
              }}
              onDelete={() => void run(`delete:${fact.id}`, () => onDelete({ matchId: fact.matchId, id: fact.id, text: fact.text, place }))}
            />
          )
        )}
        {editing === "new" ? null : (
          <li>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => {
                setEditing("new")
                setText("")
              }}
            >
              <PlusIcon /> Add a fact
            </Button>
          </li>
        )}
      </ul>
      {editing === "new" ? form(match.id, null) : null}
      {tags.length ? null : (
        <Line>
          {match.sample ? "A sample chat the AI has not read." : `Nothing yet. The AI notes what ${match.theirName} says about themselves as the chat goes on.`}
        </Line>
      )}
    </div>
  )
}

/**
 * The bar over the chat: the switch between a lead's chats, and Catch me up
 * (part 54 of "features/12"), three lines on where the chat stands, what they
 * last wanted and what is open. The AI writes them on a click, and they are
 * kept until something new is said; until then a click shows or hides them.
 */
export function CatchUp({ match, busy, onAsk, children }: { match: MatchDetail; busy: string | null; onAsk: () => Promise<boolean>; children?: React.ReactNode }) {
  const [open, setOpen] = React.useState(false)
  const asking = busy === "catch-up"
  const has = match.catchUp.length > 0
  return (
    <div className="grid shrink-0 gap-2 border-b px-4 py-2">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        {children}
        {match.messages.length ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="ml-auto"
            disabled={asking}
            aria-expanded={open && has}
            onClick={() => {
              if (has) setOpen(!open)
              else void onAsk().then((ok) => ok && setOpen(true))
            }}
          >
            {asking ? <Loader2Icon className="animate-spin" /> : <ScrollTextIcon />}
            {open && has ? "Hide" : "Catch me up"}
          </Button>
        ) : null}
      </div>
      {open && has ? (
        <ul className="grid list-disc gap-1 pb-1 pl-4 text-sm leading-relaxed">
          {match.catchUp.map((line) => (
            <li key={line} className="wrap-anywhere">
              {line}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}

/** The photos they sent in the chat (part 60 of "features/12"), each opened full size by a click and deleted for good by its ×. */
export function ChatPhotos({ match, busy, onOpenPicture, onDelete }: { match: MatchDetail; busy: string | null; onOpenPicture: (picture: OpenPicture) => void; onDelete: (messageId: string) => Promise<boolean> }) {
  const [deleting, setDeleting] = React.useState<string | null>(null)
  const photos = match.messages.flatMap((message) => (message.direction === "in" && message.photoId ? [{ messageId: message.id, id: message.photoId }] : []))
  if (!photos.length) return null
  const set = photos.map((photo) => photo.id)
  return (
    <div className="grid gap-1.5">
      <p className="text-xs font-medium text-muted-foreground">From your chat</p>
      <div className="grid grid-cols-3 gap-1.5">
        {photos.map(({ messageId, id }, index) => (
          <div key={messageId} className="relative">
            <button
              type="button"
              className={cn("block w-full overflow-hidden rounded-md", focusRing)}
              aria-label={`Open the photo ${match.theirName} sent, ${index + 1} of ${photos.length}, full size`}
              onClick={() => onOpenPicture({ id, title: `Photos ${match.theirName} sent`, set })}
            >
              <DatingPicture pictureId={id} alt="" className="aspect-square w-full" />
            </button>
            <Button type="button" variant="outline" size="icon-xs" className="absolute top-1 right-1 bg-background/80" aria-label={`Delete photo ${index + 1}`} onClick={() => setDeleting(messageId)}>
              <XIcon />
            </Button>
          </div>
        ))}
      </div>
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(next) => !next && setDeleting(null)}
        title="Delete this photo?"
        description="Date deletes its copy for good, and the AI no longer sees it. The chat on the phone keeps it."
        confirmLabel="Delete photo"
        loading={busy === "delete-photo"}
        onConfirm={() => deleting && void onDelete(deleting).then((ok) => ok && setDeleting(null))}
      />
    </div>
  )
}

/**
 * Jokes the two share (part 36 of "features/12"), in a row of their own under
 * What they told you. The AI finds them, and may bring one back.
 */
export function JokeTags({ jokes, onSave }: { jokes: MatchDetail["jokes"]; /** Empty words delete it. Resolves true once saved. */ onSave: (jokeId: string, text: string) => Promise<boolean> }) {
  const [editing, setEditing] = React.useState<{ id: string; text: string } | null>(null)
  const [busy, setBusy] = React.useState<string | null>(null)
  if (!jokes.length) return null
  const save = async (id: string, text: string) => {
    setBusy(id)
    const ok = await onSave(id, text)
    setBusy(null)
    if (ok) setEditing(null)
  }
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2">
      <p className="text-xs font-medium text-muted-foreground">Jokes you share</p>
      {editing ? (
        <TagForm label="The joke" text={editing.text} busy={busy === editing.id} onText={(text) => setEditing({ ...editing, text })} onSave={() => void save(editing.id, editing.text)} onStop={() => setEditing(null)} />
      ) : null}
      <ul className="flex flex-wrap gap-1.5">
        {jokes
          .filter((joke) => joke.id !== editing?.id)
          .map((joke) => (
            <Tag key={joke.id} text={joke.text} deleting={busy === joke.id} deleteLabel={`Delete "${joke.text}"`} onChange={() => setEditing({ ...joke })} onDelete={() => void save(joke.id, "")} />
          ))}
      </ul>
    </div>
  )
}

/**
 * Went well, No spark and Didn't happen (part 1 of "features/10"), with a box
 * for what to remember, which the AI gets in every draft after it as something
 * said in person (part 53 of "features/12").
 */
export function OutcomeForm({ match, busy, onOutcome }: { match: MatchDetail; busy: string | null; onOutcome: (outcome: DateOutcome, note: string) => void }) {
  const noteId = React.useId()
  const [note, setNote] = React.useState(match.dateNote)
  return (
    <div className="grid gap-3">
      <div className="grid gap-1.5">
        <Label htmlFor={noteId} className="text-xs text-muted-foreground">
          Anything to remember?
        </Label>
        <Textarea id={noteId} value={note} rows={1} maxLength={1_000} placeholder="Sister is getting married in May." onChange={(event) => setNote(event.target.value)} />
      </div>
      <div className="flex flex-wrap gap-2">
        {DATE_OUTCOMES.map((outcome) => (
          <Button key={outcome} type="button" variant="outline" size="sm" disabled={busy === `outcome:${outcome}`} onClick={() => onOutcome(outcome, note)}>
            {busy === `outcome:${outcome}` ? <Loader2Icon className="animate-spin" /> : null}
            {DATE_OUTCOME_WORDS[outcome]}
          </Button>
        ))}
      </div>
    </div>
  )
}

/**
 * Before your date (part 13 of "features/01-chats-and-replies"): shown once
 * they said yes to the date. Their photos, three lines from the chat and
 * three questions to ask in person, their number, which a click copies, and
 * the time and place, which only the member sets. Three hours after its
 * time it asks "How did it go?" instead (part 1 of "features/10"). One that
 * went well keeps when, where and the number, and after the other two
 * answers there is no date to have a card for.
 */
export function DateBriefCard({
  match,
  calendarConnected,
  busy,
  onPlan,
  onOpenPhoto,
  onOutcome,
  onWriteAgain,
}: {
  match: MatchDetail
  /** Whether Google Calendar is connected: until it is, the button does not promise a calendar. */
  calendarConnected: boolean
  busy: string | null
  onPlan: () => void
  /** One of `photos`, the set it is opened from. */
  onOpenPhoto: (id: string, photos: string[]) => void
  onOutcome: (outcome: DateOutcome, note: string) => void
  /** Write it again: the three lines, from the whole chat. */
  onWriteAgain: () => void
}) {
  if (!match.dateAcceptedAt || (match.dateOutcome && match.dateOutcome !== "well")) return null
  const number = match.theirNumber
  const photos = match.profile?.photoIds.length ? match.profile.photoIds : match.photoId ? [match.photoId] : []
  const asks = asksHowItWent(match)
  const over = asks || match.dateOutcome === "well"
  return (
    <PanelCard storageId="date-lead-brief" title={asks ? "How did it go?" : over ? "Your date" : "Before your date"}>
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
        {asks ? (
          <OutcomeForm match={match} busy={busy} onOutcome={onOutcome} />
        ) : over ? (
          <Line>
            You said it went well. Change that in this lead's ⋮.
            {match.dateNote ? ` You noted: "${match.dateNote}"` : ""}
          </Line>
        ) : (
          <Line>
            {match.theirName} said yes {whenWords(match.dateAcceptedAt)}
            {match.dateAcceptedLine ? `: "${match.dateAcceptedLine}"` : "."}
          </Line>
        )}
        {photos.length ? (
          <div className="flex flex-wrap gap-1.5">
            {photos.slice(0, 6).map((id, index) => (
              <button key={id} type="button" className="overflow-hidden rounded-md border" aria-label={`Open ${match.theirName}'s photo ${index + 1}`} onClick={() => onOpenPhoto(id, photos)}>
                <DatingPicture pictureId={id} alt="" className="h-16 w-12" />
              </button>
            ))}
          </div>
        ) : null}
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
          <dt className="text-muted-foreground">When</dt>
          <dd>{match.dateAt ? dateTimeWords(match.dateAt) : "Not set yet"}</dd>
          <dt className="text-muted-foreground">Where</dt>
          <dd className="wrap-anywhere">
            {match.datePlace || "Not set yet"}
            {match.datePlace ? (
              <>
                {" "}
                <a href={match.dateMap || mapLink(match.datePlace)} target="_blank" rel="noreferrer" className={cn("rounded-sm underline underline-offset-2", focusRing)}>
                  Map
                </a>
              </>
            ) : null}
          </dd>
          <dt className="text-muted-foreground">Their number</dt>
          <dd className="tabular-nums">
            {number ? (
              // A click copies it. It says nothing when that works; the changed clipboard is the answer.
              <button
                type="button"
                className={cn("rounded-sm text-left underline decoration-dotted underline-offset-2", focusRing)}
                aria-label={`Copy ${match.theirName}'s number, ${number}`}
                onClick={() => void navigator.clipboard.writeText(number).catch(() => showErrorToast(`${number} could not be copied. Select it and copy it by hand.`))}
              >
                {number}
              </button>
            ) : (
              "Not sent in the chat"
            )}
          </dd>
        </dl>
        {over ? null : match.briefLines.length ? (
          <div className="grid gap-1">
            <p className="text-sm font-medium">From the chat</p>
            <ul className="grid list-disc gap-1 pl-4 text-sm leading-relaxed">
              {match.briefLines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        ) : match.sample || match.briefMadeAt ? null : (
          <Line>The AI picks three lines from the chat to remember on its next pass.</Line>
        )}
        {!over && match.briefQuestions.length ? (
          <div className="grid gap-1">
            <p className="text-sm font-medium">Ask in person</p>
            <ul className="grid list-disc gap-1 pl-4 text-sm leading-relaxed">
              {match.briefQuestions.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        ) : null}
        {!over && match.briefError ? <p className="text-sm text-destructive">{match.briefError}</p> : null}
        {over ? null : (
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onPlan}>
              <CalendarPlusIcon />
              {match.dateAt ? "Change the time or place" : planDateWords(calendarConnected)}
            </Button>
            {/* Before the first three lines there is nothing to write again. */}
            {match.briefLines.length || match.briefError ? (
              <Button type="button" variant="outline" size="sm" disabled={busy === "brief"} onClick={onWriteAgain}>
                {busy === "brief" ? <Loader2Icon className="animate-spin" /> : <RefreshCwIcon />}
                Write it again
              </Button>
            ) : null}
          </div>
        )}
      </div>
    </PanelCard>
  )
}

/**
 * The note to the AI about this chat only (part 19 of
 * "features/01-chats-and-replies"), opened by Note in the reply box. It saves
 * by itself 700ms after the last key, and at once when the field is left or
 * another lead is opened.
 */
export function ChatNote({ match, onSave }: { match: MatchDetail; onSave: (note: string) => Promise<boolean> }) {
  const noteId = React.useId()
  const [note, setNote] = React.useState(match.memberNote)
  const [status, setStatus] = React.useState<"idle" | "saving" | "saved" | "failed">("idle")
  const saved = React.useRef(match.memberNote)
  const typed = React.useRef(match.memberNote)
  // The newest save function, so the dashboard's refreshes never restart the wait.
  const saveRef = React.useRef(onSave)
  React.useEffect(() => {
    saveRef.current = onSave
  }, [onSave])

  const saveNow = React.useCallback(() => {
    const words = typed.current
    const before = saved.current
    if (words === before) return
    saved.current = words
    setStatus("saving")
    void saveRef.current(words).then((ok) => {
      // Not saved: the next key or leaving the field tries again.
      if (!ok) saved.current = before
      setStatus(ok ? "saved" : "failed")
    })
  }, [])

  React.useEffect(() => {
    typed.current = note
    if (note === saved.current) return
    const timer = setTimeout(saveNow, 700)
    return () => clearTimeout(timer)
  }, [note, saveNow])

  React.useEffect(() => () => saveNow(), [saveNow])

  return (
    <div className="grid gap-1">
      <Label htmlFor={noteId} className="px-1 text-xs text-muted-foreground">
        Note to the AI about this chat
      </Label>
      <Textarea
        id={noteId}
        value={note}
        rows={1}
        maxLength={1_000}
        placeholder="Slow down a bit. She's moving in March."
        onChange={(event) => setNote(event.target.value)}
        onBlur={saveNow}
      />
      <p className="px-1 text-xs text-muted-foreground" aria-live="polite">
        {status === "saving"
          ? "Saving…"
          : status === "saved"
            ? "Saved. The AI follows it in this chat only, and never over your rules."
            : status === "failed"
              ? "Not saved."
              : "The AI follows it in this chat only, and never over your rules."}
      </p>
    </div>
  )
}
