import * as React from "react"
import type { JSONContent } from "@tiptap/core"
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  CopyIcon,
  DownloadIcon,
  FileVideoIcon,
  FileTextIcon,
  FlagIcon,
  LayoutTemplateIcon,
  LibraryIcon,
  Link2Icon,
  Loader2Icon,
  PencilLineIcon,
  PinIcon,
  PinOffIcon,
  TagsIcon,
  Trash2Icon,
  Undo2Icon,
  UserIcon,
} from "lucide-react"

import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import { AiCards, AnalyseBox, SourceCard } from "@/components/note-library/import-cards"
import type { DashboardActions, SeekRequest } from "@/components/note-library/library-dashboard"
import { SourceIcon } from "@/components/note-library/library-dot"
import { AuthorPicture } from "@/components/note-library/library-left-panel"
import { HistoryDialog } from "@/components/note-library/history-dialog"
import { NoteEditor, type NoteEditorHandle } from "@/components/note-library/note-editor"
import { usePlayerPlace } from "@/components/note-library/use-player-place"
import { ContactTagsBox } from "@/components/broadcasts/contact-tags-box"
import { useReportedSaveStatus } from "@/components/settings/use-reported-save-status"
import { FormDropdown, QuestionDropdown } from "@/components/shared/clicked-dropdown"
import { RecordCollapseAll, RecordCollapseAllButton } from "@/components/shared/collapse-all"
import {
  DashboardCardHeader,
  dashboardCardHeadingClassName,
} from "@/components/shared/dashboard-card-header"
import { SelectedMenuRow } from "@/components/shared/mass-select"
import { RightPanelCover, useRightCover } from "@/components/shared/notes/page-cover"
import { MenuActionRow, MenuChoiceRow } from "@/components/shared/notes/menu-views"
import { MenuFooterButton, TabbedMenu } from "@/components/shared/notes/tabbed-menu"
import { PropertyBoxRow, PropertyFact, PropertyMenuRow, PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { SidePanelCollapseButton } from "@/components/shared/three-panels"
import { LoadingRow } from "@/components/ui/loading-row"
import { PanelCard } from "@/components/shared/panel-card"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { ErrorRow } from "@/components/ui/error-row"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import {
  analyseNoteNow,
  removeNoteImport,
  retryNoteImport,
  retryNotePostVideo,
  saveNoteHighlights,
  saveNotePlan,
} from "@/lib/api/note/imports"
import { getLibraryErrorMessage, saveAsTemplate } from "@/lib/api/note/library"
import {
  changeNotes,
  deleteNoteNow,
  duplicateLibraryNote,
  loadNoteDetail,
  loadNoteVersions,
  moveNotesToLibrary,
  restoreNoteFromTrash,
  saveNoteAuthor,
  saveNoteTags,
} from "@/lib/api/note/notes"
import { formatDateTime } from "@/lib/format/format-time"
import { quoteOneLine } from "@/lib/format/quote-text"
import { focusRing } from "@/lib/layout/focus-ring"
import { PANEL_FOOTER_PADDING, PANEL_GUTTER } from "@/lib/layout/panel-gutter"
import type { Highlight } from "@/lib/note/library/highlights"
import {
  AUTHOR_HANDLE_MAX,
  AUTHOR_NAME_MAX,
  isImportSource,
  isMoving,
  isPostSource,
  NOTE_PRIORITIES,
  NOTE_TITLE_MAX,
  noteTitle,
  PRIORITY_LABEL,
  TAGS_PER_NOTE,
  TEMPLATE_NAME_MAX,
  TRASH_DAYS,
  type LibraryPage,
  type NoteCard,
  type NoteDetail,
  type NotePriority,
  type NoteVersionSummary,
  type PlanStep,
} from "@/lib/note/library/notes"
import { noteHeadings } from "@/lib/note/notes/body"
import { markdownFileName, noteToMarkdown } from "@/lib/note/notes/markdown"
import { forgetKeptChanges, readKeptChanges, useNoteAutosave, type NoteChanges } from "@/lib/note/notes/use-note-autosave"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

/** How long after each answer the panel asks again while an import or analysis is moving. */
const POLL_MS = 3000

/**
 * The right panel: the open note. The header holds its name, typed in place,
 * the pencil for the text toolbar and the ⋮. Details is the first card, with
 * Priority, Tags, Author and Library as lines changed right there (Tyler, 30
 * Dec 2026: "every panels must have a "Details" toggle"). Then the author,
 * the note's own text edge to edge, and for an import the Video or Post card
 * and the AI's cards. Everything saves by itself.
 */
export function NotePanel({
  noteId,
  listedCard,
  reloadKey,
  seekTo,
  page,
  actions,
}: {
  noteId: string | null
  /** The note's row as the list has it now, so a change made in the middle is seen here. */
  listedCard: NoteCard | null
  /** Changes when the open note changed elsewhere on the page, so it is read again. */
  reloadKey: number
  /** A moment of this note's video to play from, asked for by the Quotes list. */
  seekTo: SeekRequest | null
  page: LibraryPage
  actions: DashboardActions
}) {
  const [loaded, setLoaded] = React.useState<{ id: string; detail: NoteDetail; round: number } | null>(null)
  const [failure, setFailure] = React.useState<{ id: string; message: string } | null>(null)
  // A note opened again (after another, or after closing) waits for a fresh
  // read rather than showing the copy read last time, which may be behind
  // what was saved since and would start the editor on old text.
  const [shownFor, setShownFor] = React.useState(noteId)
  if (noteId !== shownFor) {
    setShownFor(noteId)
    setLoaded(null)
  }
  const [reloads, setReloads] = React.useState(0)
  // The text toolbar, shown from the header's button; kept as notes change.
  const [tools, setTools] = React.useState(false)
  const refreshPage = React.useRef(actions.refreshPage)
  React.useEffect(() => {
    refreshPage.current = actions.refreshPage
  })

  React.useEffect(() => {
    if (!noteId) return
    let live = true
    loadNoteDetail(noteId)
      .then((detail) => {
        if (!live) return
        setLoaded((current) => ({ id: noteId, detail, round: (current?.round ?? 0) + 1 }))
        // Recently opened and the counts move once a note is opened.
        void refreshPage.current()
      })
      .catch((error) => {
        if (live) setFailure({ id: noteId, message: getLibraryErrorMessage(error) })
      })
    return () => {
      live = false
    }
  }, [noteId, reloads, reloadKey])

  const close = () => actions.openNote(undefined)

  // Only a library with no notes leaves the panel empty; otherwise the first
  // row opens on arrival (the Admin 3 panel design, "Right panel").
  if (!noteId) {
    return <EmptyRecord title="Note" icon={<FileTextIcon aria-hidden />} line="No notes here. New note writes one or imports a link." hideLabel="Hide the note" />
  }

  const detail = loaded?.id === noteId ? loaded.detail : null
  if (!detail) {
    const failed = failure?.id === noteId ? failure.message : null
    const title = listedCard?.id === noteId ? noteTitle(listedCard.title) : "Note"
    if (!failed) {
      // No spinner while the note loads (Tyler, 20 Oct 2026); the panel
      // simply stays empty for the moment it takes. Read out all the same.
      return (
        <>
          <EmptyRecord title={title} icon={<FileTextIcon aria-hidden />} line="" loading hideLabel="Hide the note" />
          <p className="sr-only" role="status">
            Loading the note
          </p>
        </>
      )
    }
    return (
      <RecordFrame
        avatar={<FileTextIcon aria-hidden />}
        title={title}
        hideLabel="Hide the note"
        body={
          <ErrorRow
            message={failed}
            onRetry={() => {
              setFailure(null)
              setReloads((count) => count + 1)
            }}
          />
        }
      />
    )
  }

  return (
    <OpenNote
      // A new copy of the text from the server (a restore, the other tab's
      // version, an import naming it) starts the editor over; typing never does.
      key={`${detail.id}:${loaded?.round}`}
      opened={detail}
      listedCard={listedCard}
      seekTo={seekTo}
      page={page}
      actions={actions}
      tools={tools}
      onTools={() => setTools((shown) => !shown)}
      onClose={close}
      onReload={(next) => setLoaded((current) => ({ id: next.id, detail: next, round: (current?.round ?? 0) + 1 }))}
    />
  )
}

function OpenNote({
  opened,
  listedCard,
  seekTo,
  page,
  actions,
  tools,
  onTools,
  onClose,
  onReload,
}: {
  opened: NoteDetail
  listedCard: NoteCard | null
  seekTo: SeekRequest | null
  page: LibraryPage
  actions: DashboardActions
  tools: boolean
  onTools: () => void
  onClose: () => void
  onReload: (detail: NoteDetail) => void
}) {
  const trashed = opened.deletedAt !== null
  const readOnly = trashed
  const cover = useRightCover()

  // Changes this browser kept from a visit whose save never landed. Read once,
  // as the note opens, and shown on screen straight away.
  const [kept] = React.useState(() => (readOnly ? null : readKeptChanges(opened.id)))
  const keptFits = kept?.revision === opened.revision
  const startWith: NoteChanges | null = kept?.changes ?? null

  const [title, setTitle] = React.useState(startWith?.title ?? opened.title)
  const [body, setBody] = React.useState<JSONContent>(startWith?.body ?? opened.body)
  const [initialBody] = React.useState<JSONContent>(startWith?.body ?? opened.body)
  // Everything but the text: the import, the AI's cards, tags, folder, priority.
  const [detail, setDetail] = React.useState<NoteDetail>(opened)
  const [busy, setBusy] = React.useState<string | null>(null)
  const [historyOpen, setHistoryOpen] = React.useState(false)
  // The copy History opens on, picked in the ⋮'s Versions tab.
  const [historyAt, setHistoryAt] = React.useState<string | null>(null)
  const [templateOpen, setTemplateOpen] = React.useState(false)
  const [removing, setRemoving] = React.useState(false)
  const [deletingForGood, setDeletingForGood] = React.useState(false)
  const [resolving, setResolving] = React.useState(false)
  const editorRef = React.useRef<NoteEditorHandle>(null)
  const playerRef = React.useRef<HTMLMediaElement | null>(null)
  const setSaveStatus = useReportedSaveStatus()

  const tellCard = React.useRef(actions.cardChanged)
  React.useEffect(() => {
    tellCard.current = actions.cardChanged
  })

  const autosave = useNoteAutosave({
    noteId: opened.id,
    revision: opened.revision,
    startWith: readOnly ? null : startWith,
    startInConflict: Boolean(kept) && !keptFits,
    onSaved: ({ card }) => {
      setDetail((current) => ({ ...current, ...card }))
      tellCard.current(card)
    },
  })
  const { status } = autosave

  React.useEffect(() => {
    setSaveStatus(status === "saving" ? "saving" : status === "saved" ? "saved" : "idle")
  }, [status, setSaveStatus])

  const headings = React.useMemo(() => noteHeadings(body), [body])
  const isImport = isImportSource(detail.source)
  const merged = detail.mergedFrom.length > 0 || (detail.source === "note" && detail.analyseStatus !== null)

  // Saves of tags, the plan and highlights still on their way, so an answer
  // read before one landed never puts the old value back on screen.
  const pending = React.useRef({ tags: 0, actionPlan: 0, highlights: 0 })

  /** An answer from the server about the whole note: here, and on its row in the middle. */
  const show = React.useCallback((fresh: NoteDetail) => {
    setDetail((current) => ({
      ...fresh,
      tags: pending.current.tags ? current.tags : fresh.tags,
      actionPlan: pending.current.actionPlan ? current.actionPlan : fresh.actionPlan,
      highlights: pending.current.highlights ? current.highlights : fresh.highlights,
    }))
    tellCard.current(fresh)
  }, [])

  // While the import or the analysis is moving, ask again three seconds after
  // each answer. When the import names the note, the title box follows,
  // unless something was typed in it meanwhile.
  React.useEffect(() => {
    if (!isMoving(detail)) return
    let live = true
    const timer = setTimeout(() => {
      loadNoteDetail(detail.id)
        .then((fresh) => {
          if (!live) return
          if (fresh.title !== detail.title && title === detail.title) setTitle(fresh.title)
          show(fresh)
        })
        .catch(() => {
          // A missed ask is tried again on the next change.
          if (live) setDetail((current) => ({ ...current }))
        })
    }, POLL_MS)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [detail, show, title])

  // A change made from the row's menu in the middle (priority, folder, pin)
  // shows here too.
  const [seenCard, setSeenCard] = React.useState(listedCard)
  if (listedCard !== seenCard) {
    setSeenCard(listedCard)
    if (listedCard && listedCard.id === detail.id && listedCard.updatedAt > detail.updatedAt) {
      setDetail((current) => ({ ...current, ...listedCard }))
    }
  }

  function changed(changes: NoteChanges, now = false) {
    if (readOnly) return
    autosave.change(changes, now)
  }

  async function run(name: string, work: () => Promise<unknown>) {
    if (busy) return false
    setBusy(name)
    dismissErrorToast()
    try {
      await work()
      return true
    } catch (error) {
      showErrorToast(getLibraryErrorMessage(error))
      return false
    } finally {
      setBusy(null)
    }
  }

  async function reloadFromServer() {
    onReload(await loadNoteDetail(opened.id))
  }

  /** A field outside the text: the server's answer is the row in the middle, and here. */
  async function changeOne(what: Parameters<typeof changeNotes>[1]) {
    await run("change", async () => {
      await changeNotes([detail.id], what)
      const fresh = await loadNoteDetail(detail.id)
      show(fresh)
      await actions.refreshPage()
    })
  }

  // Tags save one change at a time, each with the list as it stands.
  const tagQueue = React.useRef<Promise<unknown>>(Promise.resolve())
  function saveTags(next: string[]) {
    if (next.length > TAGS_PER_NOTE) {
      showErrorToast(`A note holds up to ${TAGS_PER_NOTE} tags`)
      return false
    }
    const before = detail.tags
    setDetail((current) => ({ ...current, tags: next }))
    pending.current.tags += 1
    tagQueue.current = tagQueue.current.then(async () => {
      try {
        const card = await saveNoteTags(detail.id, next)
        tellCard.current(card)
        await actions.refreshPage()
      } catch (error) {
        setDetail((current) => ({ ...current, tags: before }))
        showErrorToast(getLibraryErrorMessage(error))
      } finally {
        pending.current.tags -= 1
      }
    })
    return true
  }

  // The author's name and handle save one after the other, so a box left
  // while the first save is on its way is never dropped.
  const authorQueue = React.useRef<Promise<unknown>>(Promise.resolve())
  function saveAuthor(name: string, handle: string) {
    authorQueue.current = authorQueue.current.then(async () => {
      try {
        await saveNoteAuthor(detail.id, name, handle || null)
        show(await loadNoteDetail(detail.id))
        await actions.refreshPage()
      } catch (error) {
        showErrorToast(getLibraryErrorMessage(error))
      }
    })
  }

  function moveToLibrary(library: LibraryPage["otherLibraries"][number]) {
    void run("move", async () => {
      await autosave.flush()
      const moved = await moveNotesToLibrary([detail.id], library.id)
      if (moved.alreadyThere) {
        showErrorToast(`${quoteOneLine(library.name)} already has this link, so the note stayed here.`)
        return
      }
      actions.gone(detail.id)
      onClose()
    })
  }

  // The plan saves one change at a time, each with the plan as it stands, so
  // the last one sent is the one kept.
  const planQueue = React.useRef<Promise<unknown>>(Promise.resolve())
  function savePlan(steps: PlanStep[]) {
    const before = detail.actionPlan
    setDetail((current) => ({ ...current, actionPlan: steps }))
    pending.current.actionPlan += 1
    planQueue.current = planQueue.current.then(async () => {
      try {
        tellCard.current(await saveNotePlan(detail.id, steps))
      } catch (error) {
        setDetail((current) => ({ ...current, actionPlan: before }))
        showErrorToast(getLibraryErrorMessage(error))
      } finally {
        pending.current.actionPlan -= 1
      }
    })
  }

  const highlightQueue = React.useRef<Promise<unknown>>(Promise.resolve())
  function saveHighlights(highlights: Highlight[]) {
    const before = detail.highlights
    setDetail((current) => ({ ...current, highlights }))
    pending.current.highlights += 1
    highlightQueue.current = highlightQueue.current.then(async () => {
      try {
        await saveNoteHighlights(detail.id, highlights)
      } catch (error) {
        setDetail((current) => ({ ...current, highlights: before }))
        showErrorToast(getLibraryErrorMessage(error))
      } finally {
        pending.current.highlights -= 1
      }
    })
  }

  function download() {
    const file = noteToMarkdown({
      title: noteTitle(title),
      body,
      tags: detail.tags,
      priority: detail.priority,
      sourceUrl: detail.sourceUrl,
    })
    const url = URL.createObjectURL(new Blob([file], { type: "text/markdown;charset=utf-8" }))
    const link = document.createElement("a")
    link.href = url
    link.download = markdownFileName(noteTitle(title))
    link.click()
    // Later, not at once, or some browsers cancel the download.
    setTimeout(() => URL.revokeObjectURL(url), 0)
  }

  const seek = React.useCallback((ms: number) => {
    const player = playerRef.current
    if (!player) return
    player.currentTime = ms / 1000
    void player.play().catch(() => undefined)
  }, [])

  usePlayerPlace({
    playerRef,
    noteId: opened.id,
    playbackUrl: detail.playbackUrl,
    startSeconds: opened.playedSeconds,
    seekTo,
  })

  /** Where the video is now, for the clock button and "/" Video time. Null with nothing playable. */
  function videoTimeNow() {
    const player = playerRef.current
    return detail.playbackUrl && player ? Math.floor(player.currentTime * 1000) : null
  }

  function addTime() {
    const ms = videoTimeNow()
    if (ms !== null) editorRef.current?.insertTime(ms)
  }

  function addToNote(text: string, startMs: number | null) {
    editorRef.current?.insertQuote(text, startMs)
  }

  function downloadVideo() {
    // Same site, so the browser saves it under the name the server gives.
    const link = document.createElement("a")
    link.href = `/api/v1/note/${encodeURIComponent(detail.id)}/video`
    link.download = ""
    link.click()
  }

  function duplicate(library?: LibraryPage["otherLibraries"][number]) {
    void run("duplicate", async () => {
      await autosave.flush()
      const copy = await duplicateLibraryNote(detail.id, library?.id)
      if (library) {
        return
      }
      await actions.refreshAll()
      actions.openNote(copy.id)
    })
  }

  const shownTitle = noteTitle(title)

  return (
    // The shell's right panel frame (`RecordFrame`), drawn here because the
    // name is typed in place: the left page's cover behind the header, its
    // line see-through over it, then the icon that folds every card and the
    // collapse button at the edge (the Admin 3 panel design, "every right
    // panel that is not a RecordFrame"). The gaps are `RecordFrame`'s.
    <RecordCollapseAll>
    <div className="relative isolate flex h-full min-h-0 flex-col overflow-hidden bg-card">
      <RightPanelCover />
      <div>
      <DashboardCardHeader className={cn("gap-2", cover && "border-b-transparent")}>
        <span aria-hidden className="ml-1 flex size-6 shrink-0 items-center justify-center text-muted-foreground [&_svg]:size-4">
          {isImportSource(detail.source) ? <SourceIcon source={detail.source} /> : <FileTextIcon />}
        </span>
        {/* The note's name where the folder dropdown was, and the only place
            it is written now (Tyler, 20 Oct 2026), so it is where it is renamed. */}
        <input
          aria-label="Title"
          value={title}
          readOnly={readOnly}
          maxLength={NOTE_TITLE_MAX}
          placeholder="Untitled"
          className={cn(
            "h-8 min-w-0 flex-1 truncate rounded-md bg-transparent px-1 outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring/50",
            dashboardCardHeadingClassName
          )}
          onChange={(event) => {
            setTitle(event.target.value)
            changed({ title: event.target.value })
          }}
          onBlur={() => void autosave.flush()}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur()
          }}
        />
        {trashed ? (
          <>
            <Button
              type="button"
              variant="outline"
              disabled={busy !== null}
              onClick={() =>
                void run("restore", async () => {
                  await restoreNoteFromTrash(opened.id)
                  actions.gone(opened.id)
                  await reloadFromServer()
                })
              }
            >
              <Undo2Icon />
              Restore
            </Button>
            <Button type="button" variant="destructive" disabled={busy !== null} onClick={() => setDeletingForGood(true)}>
              <Trash2Icon />
              Delete for good
            </Button>
          </>
        ) : (
          <>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Text toolbar"
                  aria-pressed={tools}
                  onClick={onTools}
                  className="aria-pressed:bg-muted"
                >
                  <PencilLineIcon />
                </Button>
              </TooltipTrigger>
              <TooltipContent>{tools ? "Hide the text toolbar" : "Show the text toolbar"}</TooltipContent>
            </Tooltip>
            <NoteMenu
              page={page}
              detail={detail}
              headings={headings}
              onOutline={(index) => editorRef.current?.scrollToHeading(index)}
              onVersion={(versionId) => {
                setHistoryAt(versionId)
                setHistoryOpen(true)
              }}
              onPin={() =>
                void changeOne({ change: "pin", on: !detail.pinned })
              }
              onArchive={() =>
                void changeOne(
                  { change: "archive", on: !detail.archived }
                )
              }
              onTemplate={() => setTemplateOpen(true)}
              onDownload={download}
              onDownloadVideo={detail.hasFile && detail.playbackUrl ? downloadVideo : undefined}
              onDuplicate={duplicate}
              onTrash={() =>
                void run("trash", async () => {
                  await autosave.flush()
                  await changeNotes([opened.id], { change: "trash" })
                  actions.gone(opened.id)
                  onClose()
                })
              }
            />
          </>
        )}
        <RecordCollapseAllButton />
        <SidePanelCollapseButton side="right" label="Hide the note" />
      </DashboardCardHeader>
      </div>
      <ScrollArea className="min-h-0 flex-1">
        {/* Details, the first card, straight under the header. Marked as the
            side panel's body, so it follows Settings -> Styling -> Panel
            cards -> Opacity (UI standard, "A side panel's body"). The text
            under it brings its own space, so this box has none at its foot. */}
        <div data-side-panel-body="" className={cn("grid grid-cols-[minmax(0,1fr)]", PANEL_GUTTER, "pb-0")}>
          <RecordDetails storageId="note-library-details">
            <PropertyRows>
              {readOnly ? (
                <PropertyFact icon={<FlagIcon />} label="Priority" value={PRIORITY_LABEL[detail.priority]} />
              ) : (
                <PropertyMenuRow
                  icon={<FlagIcon />}
                  label="Priority"
                  value={PRIORITY_LABEL[detail.priority]}
                  selected={detail.priority}
                  options={NOTE_PRIORITIES.map((each) => ({ value: each, label: PRIORITY_LABEL[each] }))}
                  onPick={(priority) => void changeOne({ change: "priority", priority: priority as NotePriority })}
                />
              )}
              {readOnly ? (
                <PropertyFact
                  icon={<TagsIcon />}
                  label="Tags"
                  value={detail.tags.length ? detail.tags.join(", ") : "None"}
                  tone={detail.tags.length ? "plain" : "empty"}
                />
              ) : (
                <PropertyBoxRow
                  icon={<TagsIcon />}
                  label="Tags"
                  value={detail.tags.length ? detail.tags.join(", ") : "None"}
                  tone={detail.tags.length ? "plain" : "empty"}
                >
                  <ContactTagsBox
                    id={`note-tags-${detail.id}`}
                    tags={detail.tags}
                    knownTags={page.tags.map((each) => each.tag)}
                    onAdd={(tag) => saveTags([...detail.tags, tag.trim().toLowerCase()])}
                    onRemove={(tag) => void saveTags(detail.tags.filter((each) => each !== tag))}
                  />
                </PropertyBoxRow>
              )}
              {readOnly ? (
                <PropertyFact
                  icon={<UserIcon />}
                  label="Author"
                  value={detail.authorName ?? "None"}
                  tone={detail.authorName ? "plain" : "empty"}
                />
              ) : (
                <PropertyBoxRow
                  icon={<UserIcon />}
                  label="Author"
                  value={detail.authorName ?? "None"}
                  tone={detail.authorName ? "plain" : "empty"}
                >
                  <AuthorFields
                    noteId={detail.id}
                    name={detail.authorName ?? ""}
                    handle={detail.authorHandle ?? ""}
                    onSave={saveAuthor}
                  />
                </PropertyBoxRow>
              )}
              {readOnly || !page.otherLibraries.length ? (
                <PropertyFact icon={<LibraryIcon />} label="Library" value={page.library.name} />
              ) : (
                <PropertyMenuRow
                  icon={<LibraryIcon />}
                  label="Library"
                  value={page.library.name}
                  selected={page.library.id}
                  options={[
                    { value: page.library.id, label: page.library.name },
                    ...page.otherLibraries.map((library) => ({ value: library.id, label: library.name })),
                  ]}
                  onPick={(id) => {
                    const library = page.otherLibraries.find((each) => each.id === id)
                    if (library) moveToLibrary(library)
                  }}
                />
              )}
            </PropertyRows>
          </RecordDetails>
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 px-3.75 pt-3 empty:hidden">
          {trashed ? (
            <p className="text-sm text-muted-foreground" role="status">
              This note is in Trash. Restore it to change it. It is deleted for good {TRASH_DAYS} days after it went there.
            </p>
          ) : null}

          {detail.authorName ? (
            <div className="flex min-w-0 items-center gap-2 px-1">
              <AuthorPicture name={detail.authorName} url={detail.authorPictureUrl} className="size-6 text-xs" />
              <button
                type="button"
                onClick={() => actions.setSearch({ author: detail.authorName ?? undefined, tab: undefined })}
                className={cn("min-w-0 truncate rounded-sm text-sm font-medium hover:underline", focusRing)}
              >
                {detail.authorName}
              </button>
              {detail.authorHandle ? (
                <span className="truncate text-sm text-muted-foreground">@{detail.authorHandle}</span>
              ) : null}
            </div>
          ) : null}

          {status === "offline" ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
              <Loader2Icon className="size-3.5 animate-spin" />
              Not saved yet, trying again. What you typed is kept in this browser.
            </p>
          ) : null}
        </div>

        {/* The text runs edge to edge as part of the panel, with no card
            around it (Tyler, 20 Oct 2026). */}
        {/* With something above it (the author), the shown toolbar gets its own top line. */}
        <div className={cn(tools && !readOnly && (trashed || detail.authorName || status === "offline") && "mt-3 border-t")}>
          <NoteEditor
            ref={editorRef}
            inset
            tools={tools && !readOnly}
            libraryId={detail.libraryId}
            noteId={opened.id}
            initial={initialBody}
            editable={!readOnly}
            linkTitles={opened.linkTitles}
            onOpenNote={actions.openNote}
            onSeek={detail.playbackUrl ? seek : undefined}
            videoTimeNow={videoTimeNow}
            onChange={(next) => {
              setBody(next)
              changed({ body: next })
            }}
          />
        </div>

        {/* The panel gutter, so the cards sit where Settings -> Styling ->
            Panel cards -> Edge to edge puts them, as every side panel's do
            (the shell's rule reaches past `--panel-gutter`). Not marked as
            the side panel's body: Details above is the panel's first card. */}
        <div className={cn("grid grid-cols-[minmax(0,1fr)] empty:hidden", PANEL_GUTTER, "gap-3.75")}>
          {isImport ? (
            <SourceCard
              detail={detail}
              busy={busy}
              readOnly={readOnly}
              playerRef={playerRef}
              onAnalyse={() => void run("analyse", async () => show(await analyseNoteNow(detail.id)))}
              onRetry={() => void run("retry", async () => show(await retryNoteImport(detail.id)))}
              onRetryVideo={() => void run("video", async () => show(await retryNotePostVideo(detail.id)))}
              onRemove={() => setRemoving(true)}
              onHighlights={saveHighlights}
              onAddTime={addTime}
              analyseInFooter
            />
          ) : null}

          {isImport || merged ? (
            <AiCards
              detail={detail}
              playable={detail.playbackUrl !== null}
              busy={busy !== null}
              readOnly={readOnly}
              playerRef={playerRef}
              onSeek={seek}
              onPlan={savePlan}
              onHighlights={saveHighlights}
              onAddToNote={addToNote}
              onRetryMerge={() => void run("analyse", async () => show(await analyseNoteNow(detail.id)))}
            />
          ) : null}

          {opened.linkedFrom.length ? (
            <PanelCard storageId="note-library-linked-from" icon={<Link2Icon />} title="Linked from">
              <ul className="grid gap-1">
                {opened.linkedFrom.map((link) => (
                  <li key={link.id}>
                    <button
                      type="button"
                      onClick={() => actions.openNote(link.id)}
                      className={cn("flex items-center gap-2 rounded-sm text-left text-sm text-primary hover:underline", focusRing)}
                    >
                      <FileTextIcon aria-hidden className="size-3.5" />
                      {noteTitle(link.title)}
                    </button>
                  </li>
                ))}
              </ul>
            </PanelCard>
          ) : null}
        </div>
      </ScrollArea>

      {/* Analyse, pinned to the bottom of an imported note (Tyler, 15 Nov
          2026). No word count or reading time ("remove these labels"), and
          the price is Analyse's tooltip, not a line beside it. Light grey,
          as every record's footer is (Tyler, 30 Dec 2026: "make sure all the
          footer bg is light gray too"). */}
      {isImport && !trashed ? (
        <div className={cn("flex shrink-0 flex-wrap items-center gap-2 border-t bg-muted/50", PANEL_FOOTER_PADDING)}>
          <AnalyseBox
            detail={detail}
            busy={busy}
            priceAsTooltip
            onAnalyse={() => void run("analyse", async () => show(await analyseNoteNow(detail.id)))}
            onRetry={() => void run("retry", async () => show(await retryNoteImport(detail.id)))}
          />
        </div>
      ) : null}

      <HistoryDialog
        libraryId={detail.libraryId}
        noteId={opened.id}
        open={historyOpen}
        startAt={historyAt}
        onClose={() => setHistoryOpen(false)}
        onRestored={(fresh) => {
          setHistoryOpen(false)
          // What this copy had not saved belongs to the text that was replaced.
          autosave.discard()
          forgetKeptChanges(opened.id)
          actions.cardChanged(fresh)
          onReload(fresh)
        }}
      />
      {templateOpen ? (
        <SaveTemplateForm
          defaultName={shownTitle}
          onClose={() => setTemplateOpen(false)}
          onSave={async (name) => {
            await autosave.flush()
            const ok = await run("template", () => saveAsTemplate(opened.id, name))
            if (ok) {
              setTemplateOpen(false)
              await actions.refreshPage()
            }
            return ok
          }}
        />
      ) : null}
      <QuestionDropdown
        open={removing}
        onOpenChange={setRemoving}
        title={isPostSource(detail.source) ? "Remove the post?" : "Remove the video?"}
        description="The link, the saved file, the author and the Summary, Action plan and Quotes go. The note and its own text stay, as a plain note."
        confirmLabel={isPostSource(detail.source) ? "Remove post" : "Remove video"}
        loading={busy === "remove"}
        onConfirm={() =>
          void run("remove", async () => {
            const fresh = await removeNoteImport(detail.id)
            setRemoving(false)
            show(fresh)
            await actions.refreshAll()
          })
        }
      />
      <QuestionDropdown
        open={deletingForGood}
        onOpenChange={setDeletingForGood}
        title={`Delete ${quoteOneLine(shownTitle)} for good?`}
        description="It cannot be brought back, and its earlier copies and saved video go with it."
        confirmLabel="Delete for good"
        loading={busy === "delete"}
        onConfirm={() =>
          void run("delete", async () => {
            await deleteNoteNow(opened.id)
            setDeletingForGood(false)
            actions.gone(opened.id)
            onClose()
          })
        }
      />
      <Dialog open={status === "conflict"} onOpenChange={() => undefined}>
        <DialogContent variant="admin" showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>This note changed in another tab</DialogTitle>
            <DialogDescription>
              Another tab or device saved this note after you started typing here. Pick the version to keep.
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <p className="text-sm">
              “Keep this tab's version” saves what is on this screen over the other one; the other one stays in
              History. “Use the other version” throws away what this tab has not saved.
            </p>
          </DialogBody>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="lg"
              disabled={resolving}
              onClick={() => {
                setResolving(true)
                autosave.discard()
                void reloadFromServer()
                  .catch((error) => showErrorToast(getLibraryErrorMessage(error)))
                  .finally(() => setResolving(false))
              }}
            >
              Use the other version
            </Button>
            <Button
              type="button"
              size="lg"
              disabled={resolving}
              onClick={() => {
                setResolving(true)
                loadNoteDetail(opened.id)
                  .then((fresh) => {
                    // Everything on screen is the version to keep; then one save.
                    autosave.change({ title, body })
                    autosave.keepMine(fresh.revision)
                  })
                  .catch((error) => showErrorToast(getLibraryErrorMessage(error)))
                  .finally(() => setResolving(false))
              }}
            >
              {resolving ? <Loader2Icon className="animate-spin" /> : null}
              Keep this tab's version
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
    </RecordCollapseAll>
  )
}

/**
 * The note's ⋮: the shell's flat tabbed menu, 20.4rem wide. The note's fields
 * are lines in its Details card, so none is here.
 *
 * - **General:** what is done to the note as a whole, a row each, with Move
 *   to Trash in red at the foot, which stays in view.
 * - **Outline:** the note's headings; one click scrolls to it.
 * - **Versions:** the earlier copies; one click opens History on it.
 */
function NoteMenu({
  page,
  detail,
  headings,
  onOutline,
  onVersion,
  onPin,
  onArchive,
  onTemplate,
  onDownload,
  onDownloadVideo,
  onDuplicate,
  onTrash,
}: {
  page: LibraryPage
  detail: NoteDetail
  headings: { level: number; text: string; index: number }[]
  onOutline: (index: number) => void
  /** Opens History on that copy, or on the newest with none. */
  onVersion: (versionId: string | null) => void
  onPin: () => void
  onArchive: () => void
  onTemplate: () => void
  onDownload: () => void
  /** Absent when the note has no saved video or sound. */
  onDownloadVideo?: () => void
  /** A copy here, or with a library, there. */
  onDuplicate: (library?: LibraryPage["otherLibraries"][number]) => void
  onTrash: () => void
}) {
  const [open, setOpen] = React.useState(false)
  /** Runs a pick and shuts the menu, as a menu row does. */
  const pick = (work: () => void) => () => {
    setOpen(false)
    work()
  }

  return (
    <TabbedMenu
      flat
      label="Note menu"
      align="end"
      width="20.4rem"
      open={open}
      onOpenChange={setOpen}
      tabs={[
        {
          value: "general",
          label: "General",
          content: (
            <div className="grid p-1.5">
              <MenuActionRow
                id="note-pin"
                icon={detail.pinned ? <PinOffIcon /> : <PinIcon />}
                label={detail.pinned ? "Unpin" : "Pin to the top"}
                onClick={pick(onPin)}
              />
              <MenuActionRow
                id="note-archive"
                icon={detail.archived ? <ArchiveRestoreIcon /> : <ArchiveIcon />}
                label={detail.archived ? "Unarchive" : "Archive"}
                onClick={pick(onArchive)}
              />
              <MenuActionRow id="note-duplicate" icon={<CopyIcon />} label="Duplicate" onClick={pick(() => onDuplicate())} />
              {page.otherLibraries.length ? (
                <MenuChoiceRow
                  id="note-duplicate-to"
                  icon={<CopyIcon />}
                  label="Duplicate to library"
                  value=""
                  selected=""
                  options={page.otherLibraries.map((library) => ({ value: library.id, label: library.name }))}
                  onPick={(id) => {
                    const library = page.otherLibraries.find((each) => each.id === id)
                    if (library) pick(() => onDuplicate(library))()
                  }}
                />
              ) : null}
              <MenuActionRow id="note-template" icon={<LayoutTemplateIcon />} label="Save as template…" onClick={pick(onTemplate)} />
              <MenuActionRow id="note-download" icon={<DownloadIcon />} label="Download as Markdown" onClick={pick(onDownload)} />
              {onDownloadVideo ? (
                <MenuActionRow
                  id="note-download-video"
                  icon={<FileVideoIcon />}
                  label={`Download ${detail.mediaKind === "audio" ? "sound" : "video"}`}
                  onClick={pick(onDownloadVideo)}
                />
              ) : null}
            </div>
          ),
          footer: (
            <MenuFooterButton icon={<Trash2Icon className="text-destructive" />} onClick={pick(onTrash)}>
              <span className="text-destructive">Move to Trash</span>
            </MenuFooterButton>
          ),
        },
        {
          value: "outline",
          label: "Outline",
          content: headings.length ? (
            <div className="grid p-1.5">
              {headings.map((heading) => (
                <SelectedMenuRow
                  key={heading.index}
                  onClick={pick(() => onOutline(heading.index))}
                  className={heading.level === 1 ? "font-medium" : undefined}
                >
                  <span className="truncate" style={{ paddingLeft: `${(heading.level - 1) * 12}px` }}>
                    {heading.text || "Untitled heading"}
                  </span>
                </SelectedMenuRow>
              ))}
            </div>
          ) : (
            <p className="px-4 py-3 text-sm text-muted-foreground">No headings yet. Type / and pick a heading.</p>
          ),
        },
        {
          value: "versions",
          label: "Versions",
          content: <VersionsList noteId={detail.id} onPick={(id) => pick(() => onVersion(id))()} />,
        },
      ]}
    />
  )
}

/** The note's earlier copies, newest first; one press opens History on it. */
function VersionsList({ noteId, onPick }: { noteId: string; onPick: (versionId: string) => void }) {
  const [versions, setVersions] = React.useState<NoteVersionSummary[] | null>(null)
  const [failure, setFailure] = React.useState<string | null>(null)
  const [reloads, setReloads] = React.useState(0)
  React.useEffect(() => {
    let live = true
    loadNoteVersions(noteId)
      .then((list) => {
        if (live) setVersions(list)
      })
      .catch((error) => {
        if (live) setFailure(getLibraryErrorMessage(error))
      })
    return () => {
      live = false
    }
  }, [noteId, reloads])
  if (failure) {
    return (
      <ErrorRow
        message={failure}
        onRetry={() => {
          setFailure(null)
          setReloads((count) => count + 1)
        }}
      />
    )
  }
  if (!versions) return <LoadingRow label="Loading earlier copies" />
  if (!versions.length) {
    return <p className="px-4 py-3 text-sm text-muted-foreground">No earlier copies yet. One is kept once you have written for a while.</p>
  }
  return (
    <div className="grid p-1.5">
      {versions.map((version) => (
        <SelectedMenuRow key={version.id} onClick={() => onPick(version.id)}>
          <span className="grid min-w-0 gap-0.5">
            <span className="truncate">{formatDateTime(version.createdAt)}</span>
            <span className="truncate text-xs text-muted-foreground">
              {noteTitle(version.title)}, {version.words} words
            </span>
          </span>
        </SelectedMenuRow>
      ))}
    </div>
  )
}

/**
 * Save as template: one name to type, in a dropdown that hangs from the ⋮ it
 * was picked in. It is mounted only while it is open, so it starts on the
 * note's name each time.
 */
function SaveTemplateForm({
  defaultName,
  onClose,
  onSave,
}: {
  defaultName: string
  onClose: () => void
  onSave: (name: string) => Promise<boolean>
}) {
  const [name, setName] = React.useState(defaultName)
  const [invalid, setInvalid] = React.useState(false)
  const [saving, setSaving] = React.useState(false)
  async function save() {
    if (!name.trim()) {
      setInvalid(true)
      showErrorToast("Give the template name first")
      return
    }
    setSaving(true)
    const ok = await onSave(name)
    setSaving(false)
    if (!ok) setInvalid(true)
  }
  return (
    <FormDropdown
      open
      title="Save as template"
      tip="New notes in this library can start from this note's title and text."
      dirty={name !== defaultName}
      busy={saving}
      submitLabel="Create template"
      onSubmit={() => void save()}
      onClose={onClose}
    >
      <div className="grid gap-2">
        <Label htmlFor="note-template-name">Template name</Label>
        <Input
          id="note-template-name"
          autoFocus
          value={name}
          maxLength={TEMPLATE_NAME_MAX}
          aria-invalid={invalid || undefined}
          onChange={(event) => {
            setName(event.target.value)
            setInvalid(false)
          }}
        />
      </div>
    </FormDropdown>
  )
}

/**
 * The author's name and handle, in the box the Author line of Details opens:
 * read from the link and editable (Tyler, 20 Oct 2026: "Read from link but I
 * can edit it"). Each saves when it is left, and an unchanged one sends
 * nothing. Notes group by the name, so the same name on a channel and an X
 * account is one author. An empty name takes the author off.
 */
function AuthorFields({
  noteId,
  name: savedName,
  handle: savedHandle,
  onSave,
}: {
  noteId: string
  name: string
  handle: string
  onSave: (name: string, handle: string) => void
}) {
  const [name, setName] = React.useState(savedName)
  const [handle, setHandle] = React.useState(savedHandle)
  // What the server answered may be tidier than what was typed. Each box
  // follows its own answer, so a name's save never wipes a handle being typed.
  const [wasName, setWasName] = React.useState(savedName)
  if (wasName !== savedName) {
    setWasName(savedName)
    setName(savedName)
  }
  const [wasHandle, setWasHandle] = React.useState(savedHandle)
  if (wasHandle !== savedHandle) {
    setWasHandle(savedHandle)
    setHandle(savedHandle)
  }
  const save = () => {
    if (name.trim() === savedName && handle.trim() === savedHandle) return
    onSave(name, handle)
  }
  const leaveOnEnter = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") event.currentTarget.blur()
  }
  return (
    <>
      <div className="grid gap-2">
        <Label htmlFor={`note-author-name-${noteId}`}>Name</Label>
        <Input
          id={`note-author-name-${noteId}`}
          value={name}
          maxLength={AUTHOR_NAME_MAX}
          placeholder="Marques Brownlee"
          onChange={(event) => setName(event.target.value)}
          onBlur={save}
          onKeyDown={leaveOnEnter}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor={`note-author-handle-${noteId}`}>Handle</Label>
        <Input
          id={`note-author-handle-${noteId}`}
          value={handle}
          maxLength={AUTHOR_HANDLE_MAX}
          placeholder="@mkbhd"
          onChange={(event) => setHandle(event.target.value)}
          onBlur={save}
          onKeyDown={leaveOnEnter}
        />
      </div>
    </>
  )
}
