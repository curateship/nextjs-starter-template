import * as React from "react"
import { NotebookPenIcon, PinIcon, PinOffIcon, PlusIcon, Trash2Icon, UserIcon, ClockIcon, Loader2Icon } from "lucide-react"

import { useFolds } from "@/components/crm/crm-table"
import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import { useBlankSpaceMenu } from "@/components/project/blank-space-menu"
import { PageNoteEditor } from "@/components/project/project-page-notes"
import { RenameArea, RowNameField } from "@/components/project/rename-area"
import { PersonAvatar } from "@/components/project/task-bits"
import { FilterRow } from "@/components/project/task-filter-popover"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { FilterPopover } from "@/components/shared/filter-popover"
import { PropertyDate, PropertyFact, PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { NO_MATCH_LINE, NoMatches, PrefetchMark } from "@/components/shared/three-panel/list-parts"
import { duplicateAction, moveActions, type RecordWork, useOpenForm, useRecordWork } from "@/components/shared/three-panel/record-actions"
import { type ListColumn, type ListGroup, RecordsList, shownRowIds, useRecordsList } from "@/components/shared/three-panel/records-list"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { deleteNote, duplicateNote, moveNote, pinNote, saveNote, type ProjectNote } from "@/lib/api/project/project-notes"
import { changeOneAtATime } from "@/lib/bulk-change"
import { formatDate } from "@/lib/format/format-time"
import { useListSearchNavigate, useListSort } from "@/lib/nav/list-search"
import { getProjectErrorMessage } from "@/lib/project/errors"
import type { NoteNode } from "@/lib/project/note-blocks"
import { projectOpenNoteKey } from "@/lib/project/panel-keys"
import { movedRow, NOTE_NAME_MAX, renamedNote } from "@/lib/project/project-notes"
import type { SectionFrame, SectionSearch } from "@/lib/project/project-sections"
import { useKeptRow } from "@/lib/project/use-kept-row"
import { useListPage } from "@/lib/project/use-list-page"
import type { ProjectNotesState } from "@/lib/project/use-project-notes"

type NoteSort = "order" | "title" | "writer" | "updated"

/** The order everyone on the project shares, which no column is. */
const USUAL = { sort: "order", direction: "asc" } as const
const startsAt = (column: NoteSort) => (column === "updated" ? "desc" : "asc")
const NO_NOTES: ProjectNote[] = []
/** A note written by an account deleted since. */
const GONE_WRITER = "gone"

const writerName = (note: ProjectNote) => note.writer?.name ?? "A deleted account"

function compareNotes(sort: NoteSort, a: ProjectNote, b: ProjectNote) {
  if (sort === "title") return a.title.localeCompare(b.title)
  if (sort === "writer") return writerName(a).localeCompare(writerName(b))
  if (sort === "updated") return a.updatedAt.localeCompare(b.updatedAt)
  return 0
}

/**
 * A project's notes, the Notes dashboard on its page (Tyler, 16 Nov 2026:
 * "remove the notes and milestone block and instead create a dashboards for
 * it"): the list in the middle and the open note on the right, drawn with the
 * shell's own list and record since 1 Jan 2027. See
 * `workspace/docs/project-notes.md`.
 *
 * They're listed pinned first, then in the order the project's people dragged
 * them into, until a heading sorts them. Everyone who can see the project sees
 * and writes all its notes; there are no private notes (Tyler, 6 Nov 2026:
 * "remove the privacy feature"). Delete puts one in the project's bin and
 * doesn't ask.
 *
 * The page loads the list once (`useProjectNotes`), so the Dashboards block
 * can count them too.
 */
export function ProjectNotesSection({
  projectId,
  state,
  search,
  frame,
}: {
  projectId: string
  state: ProjectNotesState
  search: SectionSearch
  frame: SectionFrame
}) {
  const setListSearch = useListSearchNavigate()
  const ready = state.loaded.state === "ready" ? state.loaded.list : null
  const canWrite = ready?.canWrite ?? false
  const notes = ready?.notes ?? NO_NOTES

  const sort: NoteSort = (["title", "writer", "updated"] as const).find((column) => column === search.sort) ?? "order"
  const direction = search.direction ?? startsAt(sort)
  const toggleSort = useListSort<NoteSort>({ sort, direction }, startsAt)
  const q = search.q ?? ""
  const { writer, pinned } = search

  const found = React.useMemo(() => {
    const words = q.trim().toLowerCase()
    const sign = direction === "asc" ? 1 : -1
    const kept = notes.filter(
      (note) =>
        (!words || note.title.toLowerCase().includes(words)) &&
        (!writer || (note.writer?.id ?? GONE_WRITER) === writer) &&
        (!pinned || note.pinned === (pinned === "yes"))
    )
    // Pinned ones come first whatever the sort.
    return kept.sort((a, b) => Number(b.pinned) - Number(a.pinned) || sign * compareNotes(sort, a, b))
  }, [notes, q, writer, pinned, sort, direction])
  const { rows, pager } = useListPage(found, search)

  const folds = useFolds()
  // Headings only once something is pinned; otherwise the notes are one list.
  const groups: ListGroup<ProjectNote>[] | undefined = rows.some((note) => note.pinned)
    ? [
        { key: "pinned", label: "Pinned", has: (note) => note.pinned },
        { key: "rest", label: "Notes", has: (note) => !note.pinned },
      ]
    : undefined
  const noteIds = React.useMemo(() => (ready ? ready.notes.map((note) => note.id) : null), [ready])
  const { openId, settled } = useKeptRow(projectOpenNoteKey(projectId), search.open, noteIds)
  const open = notes.find((note) => note.id === openId)

  const work = useRecordWork({ describeError: getProjectErrorMessage, refresh: state.reload })
  const filterKey = `${q}|${writer}|${pinned}`
  const list = useRecordsList({
    noun: { one: "note", many: "notes" },
    rows: rows.map((note) => ({ id: note.id, name: note.title })),
    shownIds: !settled ? [] : groups ? shownRowIds(rows, groups, folds) : undefined,
    openId,
    filterKey,
    listKey: `${filterKey}|${sort}|${direction}|${pager?.page}`,
    work,
    describeError: getProjectErrorMessage,
  })

  /** Each to the Bin in turn, without asking. */
  const remove = (ids: string[]) =>
    void work.run(() =>
      list.changeMany(ids, () => changeOneAtATime(ids, deleteNote, getProjectErrorMessage), {
        leave: true,
        could: "could not be deleted",
      })
    )

  /** The pinned notes or the rest, whole and in their shared order, with one of them moved. */
  const saveOrder = async (group: ProjectNote[], order: readonly string[]) => {
    const moved = movedRow(
      group.map((note) => note.id),
      order
    )
    if (!moved) return false
    return work.run(async () => {
      await moveNote(moved.id, moved.beforeId)
      await state.reload()
    })
  }
  const groupOf = (note: ProjectNote) => notes.filter((other) => other.pinned === note.pinned)

  /** Rows dropped in another order. A note stays among the pinned ones, or among the rest. */
  const dropRows = async (ids: string[]) => {
    for (const isPinned of [true, false]) {
      const group = notes.filter((note) => note.pinned === isPinned)
      const onPage = new Set(rows.map((note) => note.id))
      const dropped = ids.filter((id) => group.some((note) => note.id === id))
      // The ones on other pages keep their places around these.
      let next = 0
      const order = group.map((note) => (onPage.has(note.id) ? dropped[next++] : note.id))
      if (order.some((id, index) => id !== group[index].id)) return saveOrder(group, order)
    }
    return false
  }

  /** Everything that can be done to a note: its row, its right-click and its footer all read this. */
  const actionsOf = (note: ProjectNote): RecordAction[] =>
    !canWrite
      ? []
      : [
          {
            tick: "pin",
            label: note.pinned ? "Unpin" : "Pin to top",
            short: note.pinned ? "Unpin" : "Pin",
            icon: note.pinned ? PinOffIcon : PinIcon,
            act: () => work.act(note.id, () => pinNote(note.id, !note.pinned)),
          },
          duplicateAction(
            () =>
              void work.run(async () => {
                const { id } = await work.work(note.id, () => duplicateNote(note.id))
                list.open(id)
              })
          ),
          ...moveActions(
            groupOf(note).map((other) => other.id),
            note.id,
            (order) => void saveOrder(groupOf(note), order)
          ),
          { tick: "delete", label: "Delete", icon: Trash2Icon, destructive: true, act: () => remove([note.id]) },
        ]

  const create = async () => {
    const id = await state.create()
    if (id) list.open(id)
  }
  const blank = useBlankSpaceMenu(
    canWrite ? { label: "New note", icon: <PlusIcon className="size-4" />, onSelect: () => void create() } : null
  )

  const writers = React.useMemo(
    () => [...new Map(notes.map((note) => [note.writer?.id ?? GONE_WRITER, writerName(note)]))].sort((a, b) => a[1].localeCompare(b[1])),
    [notes]
  )
  const clearFilters = () => setListSearch({ q: undefined, writer: undefined, pinned: undefined, page: undefined })
  const filtered = Boolean(q.trim() || writer || pinned)
  const allPinned = list.ticked.length > 0 && list.ticked.every((id) => notes.find((note) => note.id === id)?.pinned)

  const columns: ListColumn<ProjectNote, NoteSort>[] = [
    {
      key: "writer",
      label: "Written by",
      column: "preview",
      className: "hidden md:hidden @xl:table-cell",
      cell: (note) => <span className="block max-w-48 truncate">{writerName(note)}</span>,
    },
    { key: "updated", label: "Changed", cell: (note) => formatDate(note.updatedAt) },
  ]

  const middle = (
    <RenameArea
      readOnly={!canWrite}
      noun="note"
      className="flex min-h-0 flex-1 flex-col"
      onContextMenu={blank.onContextMenu}
      onSave={(id, name) => work.saves(id, () => saveNote(id, renamedNote(state.bodyOf(id), name)))}
    >
      <RecordsList<ProjectNote, NoteSort>
        name="project-notes"
        list={list}
        rows={rows}
        // No dragging while a search, a filter or a sort hides the shared order.
        onOrder={canWrite && !filtered && sort === "order" ? dropRows : undefined}
        heading={{ icon: NotebookPenIcon, label: "Notes" }}
        search={{ value: q, label: "Search notes by name" }}
        filter={
          <FilterPopover
            contentClassName="w-72"
            count={Number(Boolean(writer)) + Number(Boolean(pinned))}
            onClear={() => setListSearch({ writer: undefined, pinned: undefined, page: undefined })}
            save={null}
          >
            <div className="grid grid-cols-[5rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2">
              <FilterRow id="notes-filter-writer" label="Written by">
                <Select
                  value={writer ?? "all"}
                  onValueChange={(value) => setListSearch({ writer: value === "all" ? undefined : value, page: undefined })}
                >
                  <SelectTrigger id="notes-filter-writer" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Anyone</SelectItem>
                    {writers.map(([id, name]) => (
                      <SelectItem key={id} value={id}>
                        {name}
                      </SelectItem>
                    ))}
                    {/* From an old address: somebody with no note here any more, so it can still be cleared. */}
                    {writer && !writers.some(([id]) => id === writer) ? <SelectItem value={writer}>Nobody here</SelectItem> : null}
                  </SelectContent>
                </Select>
              </FilterRow>
              <FilterRow id="notes-filter-pinned" label="Pinned">
                <Select
                  value={pinned ?? "all"}
                  onValueChange={(value) => setListSearch({ pinned: value === "all" ? undefined : value, page: undefined })}
                >
                  <SelectTrigger id="notes-filter-pinned" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All notes</SelectItem>
                    <SelectItem value="yes">Pinned</SelectItem>
                    <SelectItem value="no">Not pinned</SelectItem>
                  </SelectContent>
                </Select>
              </FilterRow>
            </div>
          </FilterPopover>
        }
        primary={
          canWrite ? (
            <DashboardToolbarButton type="button" aria-label="New note" disabled={state.busy} onClick={() => void create()}>
              {state.busy ? <Loader2Icon className="size-4 animate-spin" /> : <PlusIcon className="size-4" />}
              <span className="@max-3xl:sr-only">New note</span>
            </DashboardToolbarButton>
          ) : null
        }
        main={{
          label: "Note",
          key: "title",
          cell: (note) => ({
            name: note.title,
            lead: <PersonAvatar name={writerName(note)} avatarUrl={note.writer?.avatarUrl} />,
            children: (
              <>
                <RowNameField id={note.id} name={note.title} maxLength={NOTE_NAME_MAX} />
                <PrefetchMark id={note.id} />
                {note.pinned ? (
                  <>
                    <PinIcon className="size-3.5 shrink-0 fill-amber-400 text-amber-500" aria-hidden />
                    <span className="sr-only">Pinned</span>
                  </>
                ) : null}
              </>
            ),
          }),
        }}
        columns={columns}
        sort={sort}
        direction={direction}
        onSort={toggleSort}
        usualSort={USUAL}
        groups={groups}
        folds={folds}
        actions={actionsOf}
        bulk={
          canWrite
            ? {
                actions: [
                  {
                    tick: "pin",
                    label: allPinned ? "Unpin" : "Pin to top",
                    icon: allPinned ? PinOffIcon : PinIcon,
                    act: () => list.change(() => changeOneAtATime(list.ticked, (id) => pinNote(id, !allPinned), getProjectErrorMessage)),
                  },
                  duplicateAction(() => list.change(() => changeOneAtATime(list.ticked, duplicateNote, getProjectErrorMessage))),
                  { tick: "delete", label: "Delete", icon: Trash2Icon, destructive: true, act: () => remove(list.ticked) },
                ],
              }
            : null
        }
        empty={
          state.loaded.state === "error" ? (
            <ErrorRow message={state.loaded.message} onRetry={() => void state.reload()} />
          ) : !ready ? (
            <LoadingRow label="Loading the notes…" />
          ) : filtered ? (
            <NoMatches words={q} noun="notes" onClear={clearFilters} />
          ) : (
            "No notes on this project yet."
          )
        }
        pager={pager}
      />
      {blank.drawn}
    </RenameArea>
  )

  return frame({
    middle,
    showRightFor: list.showRightFor,
    right: open ? (
      <OpenNote
        // Renamed in the list, it is drawn again with its new first line.
        key={`${open.id}:${work.version}`}
        note={open}
        canWrite={canWrite}
        startFocused={state.justMade === open.id}
        openForm={work.openForm}
        onSaved={state.keep}
        actions={actionsOf(open)}
      />
    ) : (
      <EmptyRecord
        title="Note"
        icon={<NotebookPenIcon />}
        loading={!settled}
        hideLabel="Hide the note"
        line={
          notes.length ? NO_MATCH_LINE : canWrite ? "No notes on this project yet. Click New note to write the first." : "No notes on this project."
        }
      />
    ),
  })
}

/** The open note: who wrote it and when it last changed, then the note itself, written in place and saving itself. */
function OpenNote({
  note,
  canWrite,
  startFocused,
  openForm,
  onSaved,
  actions,
}: {
  note: ProjectNote
  canWrite: boolean
  startFocused: boolean
  openForm: RecordWork["openForm"]
  onSaved: (noteId: string, stored: string) => void
  actions: RecordAction[]
}) {
  const saveNow = React.useRef<(() => Promise<boolean>) | null>(null)
  const flush = React.useCallback(async () => (await saveNow.current?.()) ?? true, [])
  useOpenForm(openForm, note.id, flush)
  return (
    <RecordFrame
      avatar={<NotebookPenIcon />}
      title={note.title}
      hideLabel="Hide the note"
      body={
        <>
          <RecordDetails storageId="project-note-details">
            <PropertyRows>
              <PropertyFact icon={<UserIcon />} label="Written by" value={writerName(note)} />
              <PropertyFact icon={<ClockIcon />} label="Changed" value={<PropertyDate value={note.updatedAt} time />} />
            </PropertyRows>
          </RecordDetails>
          <PageNoteEditor
            stored={note.body}
            canWrite={canWrite}
            startFocused={startFocused}
            placeholder="Write a note. Type / for a picture, a checklist and more."
            onSave={(next: NoteNode) => saveNote(note.id, next)}
            onSaved={(stored) => onSaved(note.id, stored)}
            saveNow={saveNow}
          />
        </>
      }
      footer={actions.length ? <RecordFooter kind="project-note" defaults={[]} label="More for this note" actions={actions} /> : undefined}
    />
  )
}
