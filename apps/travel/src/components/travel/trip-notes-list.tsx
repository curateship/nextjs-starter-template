import * as React from "react"
import { createPortal } from "react-dom"
import { CopyIcon, Loader2Icon, NotebookPenIcon, PinIcon, PinOffIcon, PlusIcon, Trash2Icon } from "lucide-react"

import { LocalDate } from "@/components/travel/local-day"
import { STAR_ON } from "@/components/travel/stars"
import { useTrip } from "@/components/travel/trip-context"
import { useLongPress } from "@/components/travel/use-long-press"
import { useTripAction } from "@/components/travel/use-trip-action"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { ScrollArea } from "@/components/ui/scroll-area"
import { copyNote, newTripNote, pinNote, removeNote } from "@/lib/api/travel/trip-notes"
import type { TripNote } from "@/lib/api/travel/trips"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { noteFirstLine as firstLine } from "@/lib/travel/notes"

/** A point on the page for a menu to open from, in the page's body so no scroller shifts it off the mouse. */
const PointAnchor = React.forwardRef<HTMLSpanElement, { x: number; y: number }>(function PointAnchor(
  { x, y, ...props },
  ref
) {
  return createPortal(
    <span ref={ref} aria-hidden {...props} className="pointer-events-none fixed size-0" style={{ left: x, top: y }} />,
    document.body
  )
})

/**
 * The trip's notes, in the Notes block (Travel features 6, part 2). With none
 * yet, it is one place to press that makes the first note. With some, they're
 * listed by first line and the day they last changed, pinned ones first
 * (Travel features 4, part 7), then newest first, with New note under them.
 * Right-click a note, or press and hold it on a phone, for Pin, Duplicate and
 * Delete (Tyler, 3 Nov 2026: "add right click feature to delete and duplicate
 * note in the notes list"). Delete puts the note in the trip's bin, so it
 * doesn't ask first (part 6: "Same Bin as cards"). Pressing a note opens it in
 * the left panel.
 */
export function TripNotesList() {
  const { page, refreshTrip, readOnly, openTripNote } = useTrip()
  const [menu, setMenu] = React.useState<{ note: TripNote; at: { x: number; y: number } } | null>(null)
  const [run, busy] = useTripAction(getTravelErrorMessage)

  async function create() {
    let id = ""
    const ok = await run(async () => {
      id = (await newTripNote(page.trip.id)).id
      await refreshTrip()
    })
    if (ok) openTripNote(id, { fresh: true })
  }

  const change = (work: () => Promise<unknown>) =>
    void run(async () => {
      await work()
      await refreshTrip()
    })

  if (page.notes.length === 0 && readOnly) return <p className="m-0! p-4 text-sm text-muted-foreground">No notes yet.</p>
  if (page.notes.length === 0) {
    return (
      <button
        type="button"
        disabled={busy}
        onClick={() => void create()}
        className="m-4 grid min-h-28 content-center justify-items-center gap-2 rounded-lg border border-dashed p-4 text-center text-muted-foreground hover:bg-accent/40 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset disabled:opacity-60"
      >
        {busy ? <Loader2Icon className="size-5 animate-spin" aria-hidden /> : <NotebookPenIcon className="size-5" aria-hidden />}
        <span className="text-sm font-medium text-foreground">Add a note</span>
      </button>
    )
  }

  return (
    <>
      {/* The block's tile is capped in height: a long list scrolls, and New note stays in view under it. */}
      <div className="flex min-h-0 flex-col">
        {/* Its list styles are its own, not the ones a list written in the description has. */}
        <ScrollArea className="flex min-h-0 flex-col" viewportClassName="min-h-0">
          <ul className="m-0! grid list-none! grid-cols-[minmax(0,1fr)] gap-0.5 px-2! py-2!">
            {page.notes.map((note) => (
              <NoteRow
                key={note.id}
                note={note}
                onOpen={() => openTripNote(note.id)}
                onMenu={readOnly ? undefined : (at) => setMenu({ note, at })}
              />
            ))}
          </ul>
        </ScrollArea>
        {readOnly ? null : (
          <div className="shrink-0 px-4 pb-4">
            <Button type="button" variant="outline" className="w-full" disabled={busy} onClick={() => void create()}>
              {busy ? <Loader2Icon className="size-4 animate-spin" /> : <PlusIcon className="size-4" />}
              New note
            </Button>
          </div>
        )}
      </div>
      {menu ? (
        // Not modal, so a right-click on another note moves the menu there in one go.
        <DropdownMenu open onOpenChange={(next) => (next ? undefined : setMenu(null))} modal={false}>
          <DropdownMenuTrigger asChild>
            <PointAnchor x={menu.at.x} y={menu.at.y} />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-44" onCloseAutoFocus={(event) => event.preventDefault()}>
            <DropdownMenuItem onSelect={() => change(() => pinNote(menu.note.id, !menu.note.pinned))}>
              {menu.note.pinned ? <PinOffIcon className="size-4" /> : <PinIcon className="size-4" />}
              {menu.note.pinned ? "Unpin" : "Pin"}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => change(() => copyNote(menu.note.id))}>
              <CopyIcon className="size-4" />
              Duplicate
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={() => change(() => removeNote(menu.note.id))}>
              <Trash2Icon className="size-4" />
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </>
  )
}

/** One note in the list: its first line and the day it last changed. `onMenu` is left out with no signal. */
function NoteRow({
  note,
  onOpen,
  onMenu,
}: {
  note: TripNote
  onOpen: () => void
  onMenu: ((at: { x: number; y: number }) => void) | undefined
}) {
  const longPress = useLongPress(onMenu)
  return (
    <li className="m-0!">
      <button
        type="button"
        data-note-id={note.id}
        onClick={onOpen}
        onContextMenu={(event) => {
          event.preventDefault()
          onMenu?.({ x: event.clientX, y: event.clientY })
        }}
        {...longPress}
        className="grid w-full min-w-0 gap-0.5 rounded-md px-2 py-2 text-left hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset [@media(hover:none)]:select-none [@media(hover:none)]:[-webkit-touch-callout:none]"
      >
        <span className="flex min-w-0 items-center gap-1.5">
          {note.pinned ? <PinIcon className={`size-3.5 shrink-0 ${STAR_ON}`} aria-label="Pinned" role="img" /> : null}
          <span className="truncate text-sm font-medium">{firstLine(note.body)}</span>
        </span>
        <span className="text-xs text-muted-foreground"><LocalDate moment={note.updatedAt} /></span>
      </button>
    </li>
  )
}
