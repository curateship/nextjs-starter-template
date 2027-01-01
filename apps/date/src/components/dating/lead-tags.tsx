import * as React from "react"
import { Loader2Icon, PlusIcon, Undo2Icon, XIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { deleteMatchFact, restoreMatchFact, restoreMatchJoke, saveMatchFact, saveMatchJoke } from "@/lib/api/dating/chats"
import type { MatchDetail } from "@/lib/api/dating/dashboard"
import { appName } from "@/lib/dating/options"
import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

import { useDating } from "./use-dating"

const TAG_MAX = 200

type TagItem = {
  /** The chat it is from. */
  matchId: string
  id: string
  text: string
  /** The app it was said on, for a person on two. */
  from?: string | null
}

/** A deleted fact or joke, and its place among the tags, which its "Deleted" keeps. */
export type DeletedTag = { matchId: string; id: string; text: string; place: number }

/** What was deleted since the lead was opened, for Undo. The record keeps it, since the tags go with their tab. */
export type DeletedTags = { deleted: DeletedTag[]; setDeleted: React.Dispatch<React.SetStateAction<DeletedTag[]>> }

/** The box a fact or a joke is changed in. Leaving it or Enter saves, and Escape keeps the words as they were (part 4 of "Polish/01"). */
function TagBox({ label, value, busy, placeholder, onSave, onStop }: { label: string; value: string; busy: boolean; placeholder?: string; onSave: (text: string) => void; onStop: () => void }) {
  const [text, setText] = React.useState(value)
  const stopped = React.useRef(false)
  return (
    <li className="relative w-full">
      <Input
        aria-label={label}
        value={text}
        maxLength={TAG_MAX}
        autoFocus
        placeholder={placeholder}
        aria-busy={busy}
        className={cn(busy && "pr-8")}
        onChange={(event) => setText(event.target.value)}
        onBlur={() => !stopped.current && onSave(text)}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur()
          if (event.key !== "Escape") return
          // The box's own Escape: the panel and the list behind it never hear it.
          event.stopPropagation()
          stopped.current = true
          onStop()
        }}
      />
      {busy ? <Loader2Icon aria-hidden className="absolute top-1/2 right-2.5 size-4 -translate-y-1/2 animate-spin text-muted-foreground" /> : null}
    </li>
  )
}

/** A fact or a joke as a small tag, whole however long it is: a click changes it, its × deletes it. */
function Tag({ text, from, deleting, deleteLabel, onChange, onDelete }: { text: string; from?: string | null; deleting: boolean; deleteLabel: string; onChange: () => void; onDelete: () => void }) {
  return (
    <li className="max-w-full min-w-0">
      <Badge variant="secondary" className="h-auto max-w-full items-start gap-0 py-0 pr-0 font-normal whitespace-normal">
        <button type="button" className={cn("my-auto min-w-0 cursor-pointer rounded-sm py-0.5 text-left wrap-anywhere", focusRing)} aria-label={`Change "${text}"${from ? `, from ${from}` : ""}`} onClick={onChange}>
          {text}
        </button>
        <button
          type="button"
          // 24 by 24 to click, whatever the size of the ×.
          className={cn("flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-sm text-muted-foreground hover:text-foreground", focusRing)}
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

const NEW = "new"

/**
 * Facts or jokes as small tags. A click on one opens its box in its place, the
 * width of the row. Leaving the box saves it, and when that save fails it stays
 * with its words, also when another tag was clicked meanwhile. Emptied, it
 * deletes the tag. A deleted one says "Deleted" where it was, with Undo, until
 * another lead is opened.
 */
function TagList({
  label,
  items,
  deleted,
  setDeleted,
  deleteLabel,
  add,
  empty,
  onSave,
  onDelete,
  onRestore,
}: DeletedTags & {
  /** What the box holds, for a screen reader. */
  label: string
  items: TagItem[]
  deleteLabel: (text: string) => string
  /** Lets the member add one, to this chat. */
  add?: { matchId: string; label: string; name: string; placeholder: string }
  /** While there is none. */
  empty?: string
  /** Resolves true once saved. `item` is null for a new one. */
  onSave: (matchId: string, item: TagItem | null, text: string) => Promise<boolean>
  onDelete: (tag: DeletedTag) => Promise<boolean>
  /** Undo: resolves true once it is back. */
  onRestore: (tag: DeletedTag) => Promise<boolean>
}) {
  // One the reload has not caught up with yet is drawn once, as deleted.
  const tags: Array<TagItem | DeletedTag> = items.filter((item) => !deleted.some((gone) => gone.id === item.id))
  for (const gone of [...deleted].sort((a, b) => a.place - b.place)) tags.splice(gone.place, 0, gone)
  // The tag whose box is open, NEW while one is being added, or null.
  const [editing, setEditing] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState<string | null>(null)
  // The save of the box just left, which a click on another tag waits for.
  const saving = React.useRef<Promise<boolean> | null>(null)

  async function run(key: string, work: () => Promise<boolean>) {
    setBusy(key)
    try {
      return await work()
    } finally {
      setBusy(null)
    }
  }

  const remove = async (tag: DeletedTag) => {
    const ok = await onDelete(tag)
    if (ok) setDeleted((now) => [...now, tag])
    return ok
  }

  const save = (id: string, text: string) => {
    const place = tags.findIndex((tag) => tag.id === id)
    const item = items.find((each) => each.id === id) ?? null
    const matchId = item?.matchId ?? add?.matchId
    if (!matchId || text === (item?.text ?? "") || (!item && !text.trim())) return setEditing(null)
    const work = run(id, () => (item && !text.trim() ? remove({ matchId, id, text: item.text, place }) : onSave(matchId, item, text)))
    saving.current = work
    void work.then((ok) => {
      saving.current = null
      if (ok) setEditing((now) => (now === id ? null : now))
    })
  }
  const open = async (id: string) => {
    if (saving.current && !(await saving.current)) return
    setEditing(id)
  }

  const box = (id: string, value: string) => (
    <TagBox
      key={`box:${id}`}
      label={id === NEW && add ? add.name : label}
      value={value}
      busy={busy === id}
      placeholder={add?.placeholder}
      onSave={(text) => save(id, text)}
      onStop={() => setEditing(null)}
    />
  )

  return (
    // One column that may shrink, so a long tag wraps rather than pushing the panel sideways.
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2">
      {empty && !tags.length ? <p className="text-sm leading-relaxed text-muted-foreground">{empty}</p> : null}
      <ul className="flex flex-wrap gap-1.5">
        {tags.map((tag, place) =>
          "place" in tag ? (
            <li key={tag.id}>
              <Badge variant="outline" className="h-auto gap-1 py-0 pr-0 font-normal text-muted-foreground">
                Deleted
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  aria-label={`Undo, and bring back "${tag.text}"`}
                  disabled={busy === `restore:${tag.id}`}
                  onClick={() => void run(`restore:${tag.id}`, () => onRestore(tag)).then((ok) => ok && setDeleted((now) => now.filter((each) => each.id !== tag.id)))}
                >
                  {busy === `restore:${tag.id}` ? <Loader2Icon className="animate-spin" /> : <Undo2Icon />}
                  Undo
                </Button>
              </Badge>
            </li>
          ) : editing === tag.id ? (
            box(tag.id, tag.text)
          ) : (
            <Tag
              key={tag.id}
              text={tag.text}
              from={tag.from}
              deleting={busy === `delete:${tag.id}`}
              deleteLabel={deleteLabel(tag.text)}
              onChange={() => void open(tag.id)}
              onDelete={() => void run(`delete:${tag.id}`, () => remove({ matchId: tag.matchId, id: tag.id, text: tag.text, place }))}
            />
          )
        )}
        {editing === NEW ? (
          box(NEW, "")
        ) : add ? (
          <li>
            <Button type="button" variant="ghost" size="xs" onClick={() => void open(NEW)}>
              <PlusIcon /> {add.label}
            </Button>
          </li>
        ) : null}
      </ul>
    </div>
  )
}

/**
 * What they told you (part 2 of "features/01-chats-and-replies"). A fact the
 * member wrote or changed is theirs, and the AI never touches it. For a person
 * on two apps the tags hold what they said in both chats, each kept with its
 * own chat, and Add a fact adds to the one showing.
 */
export function FactTags({ match, ...gone }: DeletedTags & { match: MatchDetail }) {
  const { act } = useDating()
  return (
    <TagList
      {...gone}
      label="The fact"
      items={[
        ...match.facts.map((fact) => ({ ...fact, matchId: match.id })),
        ...match.otherFacts.flatMap((chat) => chat.facts.map((fact) => ({ ...fact, matchId: chat.matchId, from: appName(chat.app) }))),
      ]}
      deleteLabel={(text) => `Delete "${text}". The AI will not add it back.`}
      add={{ matchId: match.id, label: "Add a fact", name: "A new fact", placeholder: "Has a dog called Biscuit" }}
      empty={match.sample ? "A sample chat the AI has not read." : `Nothing yet. The AI notes what ${match.theirName} says about themselves as the chat goes on.`}
      onSave={(matchId, fact, text) => act("fact", () => saveMatchFact(matchId, fact?.id ?? null, text))}
      onDelete={(fact) => act("fact", () => deleteMatchFact(fact.matchId, fact.id))}
      onRestore={(fact) => act("fact", () => restoreMatchFact(fact.matchId, fact.id))}
    />
  )
}

/** Jokes the two share (part 36 of "features/12"). The AI finds them, and may bring one back. One belongs to its own chat. */
export function JokeTags({ match, ...gone }: DeletedTags & { match: MatchDetail }) {
  const { act } = useDating()
  return (
    <TagList
      {...gone}
      label="The joke"
      items={match.jokes.map((joke) => ({ ...joke, matchId: match.id }))}
      deleteLabel={(text) => `Delete "${text}"`}
      onSave={(matchId, joke, text) => act("joke", () => saveMatchJoke(matchId, joke?.id ?? "", text))}
      // An emptied joke is a deleted one.
      onDelete={(joke) => act("joke", () => saveMatchJoke(joke.matchId, joke.id, ""))}
      onRestore={(joke) => act("joke", () => restoreMatchJoke(joke.matchId, joke.id))}
    />
  )
}
