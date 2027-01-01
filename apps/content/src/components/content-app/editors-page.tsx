import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import {
  ArrowLeftIcon,
  ClockIcon,
  FilmIcon,
  FolderIcon,
  FolderOpenIcon,
  GalleryHorizontalIcon,
  HistoryIcon,
  ImageIcon,
  Loader2Icon,
  PlusIcon,
  type LucideIcon,
} from "lucide-react"

import { NewCarouselPopover } from "@/components/carousel-studio/new-carousel-dialog"
import { StaticSlidePreview } from "@/components/carousel-studio/slide-layer"
import { StatusMenu, VideoKindMenu } from "@/components/content-app/content-kind-menu"
import { projectDrafts } from "@/components/content-app/content-layout"
import { useDraftActions } from "@/components/content-app/draft-actions"
import { DraftCardFace } from "@/components/content-app/draft-card-face"
import { DraftPanel } from "@/components/content-app/draft-panel"
import { InView } from "@/components/content-app/empty-line"
import { FilterRow } from "@/components/content-app/filter-row"
import { useLocalList } from "@/components/content-app/local-list"
import { ProjectsFrame } from "@/components/content-app/projects-frame"
import { ProjectPictureTile } from "@/components/content-app/record-picture"
import { PICTURE_EDGE, SmallDraftPicture } from "@/components/content-app/small-draft-picture"
import { TIGHT_COLUMN } from "@/components/content-app/tight-column"
import { When } from "@/components/content-app/when"
import { useCrmFrame, type CrmFrame } from "@/components/crm/crm-frame"
import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { FilterPopover } from "@/components/shared/filter-popover"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyFact, PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { useListLayout } from "@/components/shared/three-panel/list-cards"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { useRecordWork } from "@/components/shared/three-panel/record-actions"
import { RecordsList } from "@/components/shared/three-panel/records-list"
import { Hint } from "@/components/social/hint"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { NewVideoPopover } from "@/components/video-editor/new-video-popover"
import { ThumbnailPreview } from "@/components/video-thumbnails/thumbnail-layer"
import { getArchiveErrorMessage, loadArchiveItems } from "@/lib/api/archive/items"
import {
  editorProjectIdFor,
  getEditorsErrorMessage,
  loadEditorDrafts,
  loadEditorItems,
  loadEditorProjects,
  newThumbnailIn,
} from "@/lib/api/content-app/editors"
import { getArchivedErrorMessage, loadArchiveSizes } from "@/lib/api/video/archived-videos"
import { CARD_WIDTH } from "@/lib/content-app/card-shape"
import {
  EDITOR_ITEMS,
  EDITOR_LABELS,
  type EditorItemRow,
  type EditorKey,
  type EditorProjectRow,
  type EditorSearch,
  type EditorStackPicture,
  fitsVideoList,
  NO_PROJECT,
  readEditorSearch,
  VIDEO_LIST_KINDS,
} from "@/lib/content-app/editors"
import { listTimeText } from "@/lib/content-app/list-time"
import { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import { useLoad } from "@/lib/hooks/use-load"
import { useListSearchNavigate, useOpenRecord } from "@/lib/nav/list-search"
import { useRememberedChoice } from "@/lib/remembered-choice"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"
import { CONTENT_STATUS_LABELS, VIDEO_STATUSES } from "@/lib/video/project-videos"

/** Where an editor's list remembers its place in this browser: the row open and the project in. */
const EDITORS_PLACE_KEY = "content-editors-place"

/** Each editor's icon, in the list's heading and the New button. */
const EDITOR_ICONS: Record<EditorKey, LucideIcon> = { video: FilmIcon, carousel: GalleryHorizontalIcon, thumbnail: ImageIcon }

/** Under 32rem the figure columns hide and a row says them under its name. */
const FIGURE_CLASS = "hidden md:hidden @lg:table-cell"

/** "3 videos", "1 thumbnail". */
function countText(count: number, editor: EditorKey) {
  return `${count} ${count === 1 ? EDITOR_ITEMS[editor].one : EDITOR_ITEMS[editor].many}`
}

/** Opens one video, carousel or thumbnail in its editor. */
function useOpenInEditor(editor: EditorKey) {
  const navigate = useNavigate()
  return React.useCallback(
    (projectId: string, id: string) => {
      if (editor === "video") void navigate({ to: "/admin/video-editor/$projectId", params: { projectId }, search: { video: id } })
      else if (editor === "carousel") void navigate({ to: "/admin/video-carousels/$projectId", params: { projectId }, search: { carousel: id } })
      else void navigate({ to: "/admin/thumbnails/$projectId", params: { projectId }, search: { thumbnail: id } })
    },
    [editor, navigate]
  )
}

/**
 * An editor of the Editors block on the Projects dashboard
 * (`workspace/docs/editors-block.md`): the dashboard's left panel, the
 * editor's list in the middle, and the row picked on the right.
 *
 * - **The Projects table** at `?editor=video`, a row per project holding at
 *   least one video, then No project.
 * - **One project's list** at `&project=<id>` or `&project=none`, a row per
 *   video, carousel or thumbnail, each opening its editor.
 */
export function EditorsPage({ search: given, left, coverUrl }: { search: EditorSearch; left: React.ReactNode; coverUrl: string | null }) {
  // Read again here: the router hands down the address's other keys beside the checked ones.
  const search = readEditorSearch(given) ?? { editor: given.editor }
  const view = search.project ? `project:${search.project}` : "list"
  const crm = useCrmFrame<string>(`${search.editor}:${view}`)
  const { frame } = crm
  return (
    <ProjectsFrame
      crm={crm}
      left={left}
      coverUrl={coverUrl}
      placeKey={EDITORS_PLACE_KEY}
      search={search}
      section={`${search.editor}:${view}`}
      label={EDITOR_LABELS[search.editor]}
      recordLabel={search.project ? EDITOR_ITEMS[search.editor].title.slice(0, -1) : "Project"}
    >
      {search.project ? (
        <EditorItems key={`${search.editor}:${search.project}`} search={{ ...search, project: search.project }} frame={frame} />
      ) : (
        <EditorProjects key={search.editor} search={search} frame={frame} />
      )}
    </ProjectsFrame>
  )
}

/**
 * New video, New carousel or New thumbnail, the list's one primary button
 * (`editors-block.md`). It makes it in the project open, or in No project
 * from the Projects table, and opens it in its editor. A video and a
 * carousel are named first in their own popovers, as from a project's Add.
 */
function NewInEditor({ editor, project }: { editor: EditorKey; project: string }) {
  const navigate = useNavigate()
  const openInEditor = useOpenInEditor(editor)
  const [busy, setBusy] = React.useState(false)
  // The project the popover makes it in, once the server has said which (No project is made the first time).
  const [makeIn, setMakeIn] = React.useState<string | null>(null)
  const words = `New ${EDITOR_ITEMS[editor].one}`

  const press = () => {
    // A second press while the first is on its way would make a second one.
    if (busy) return
    setBusy(true)
    if (editor === "thumbnail") {
      newThumbnailIn(project)
        .then((made) => navigate({ to: "/admin/thumbnails/$projectId", params: { projectId: made.projectId }, search: { thumbnail: made.thumbnailId } }))
        .catch((error: unknown) => showErrorToast(getEditorsErrorMessage(error)))
        .finally(() => setBusy(false))
      return
    }
    editorProjectIdFor(project)
      .then(setMakeIn)
      .catch((error: unknown) => showErrorToast(getEditorsErrorMessage(error)))
      .finally(() => setBusy(false))
  }

  const button = (
    <DashboardToolbarButton type="button" aria-label={words} onClick={press} aria-busy={busy || undefined}>
      {busy ? <Loader2Icon className="size-4 animate-spin" /> : <PlusIcon className="size-4" />}
      <span className="@max-3xl:sr-only">{words}</span>
    </DashboardToolbarButton>
  )
  if (editor === "video") {
    return (
      <NewVideoPopover
        projectId={makeIn ?? ""}
        aspect="9:16"
        side="bottom"
        align="end"
        withTemplates
        anchorOnly
        open={makeIn !== null}
        onOpenChange={(next) => !next && setMakeIn(null)}
        onCreated={(videoId) => {
          if (makeIn) openInEditor(makeIn, videoId)
        }}
      >
        {button}
      </NewVideoPopover>
    )
  }
  if (editor === "carousel") {
    return (
      <NewCarouselPopover
        carouselProjectId={makeIn ?? ""}
        open={makeIn !== null}
        onOpenChange={(next) => !next && setMakeIn(null)}
        onCreated={(carousel) => {
          if (makeIn) openInEditor(makeIn, carousel.id)
        }}
      >
        {button}
      </NewCarouselPopover>
    )
  }
  return button
}

/** The stack's tile size in pixels, `size-7`; a thumbnail's design is drawn to fill it. */
const STACK_TILE_PX = 28

/**
 * The Videos (Carousels, Thumbnails) column: the pictures of the project's
 * last four (`STACK_PICTURES`), newest first, each over the one before, then
 * a last tile with how many it holds in all, as the trackers' Channels column
 * (Tyler, 3 Dec 2026: "move these avatars into the video col too"). Each is
 * the picture its card on Content shows; a thumbnail's design and a
 * carousel's first slide are drawn centre cropped to the tile (Tyler, 3 Dec
 * 2026: "yes fix the thumbnail pictures"). The card coloured ring parts the
 * tiles, and a thin line inside it shows a black picture's edge on a dark
 * panel.
 */
function PictureStack({ pictures, count }: { pictures: EditorStackPicture[]; count: number }) {
  const tile = "flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted ring-2 ring-card"
  return (
    <span className="inline-flex items-center align-middle">
      {pictures.map((picture, index) => (
        <span key={picture.id} aria-hidden className={cn(tile, PICTURE_EDGE, index > 0 && "-ml-2.5")}>
          {picture.url ? (
            <img src={picture.url} alt="" className="size-full object-cover" />
          ) : picture.design ? (
            <span className="shrink-0">
              <ThumbnailPreview
                design={picture.design}
                // As wide as fills the square: a wide one past its sides, a tall one the square's own width.
                width={picture.design.shape === "wide" ? Math.round((STACK_TILE_PX * 16) / 9) : STACK_TILE_PX}
                filterKey={`stack-${picture.id}`}
              />
            </span>
          ) : picture.cover ? (
            <span className="w-full shrink-0" style={{ aspectRatio: picture.cover.format.replace(":", " / ") }}>
              <StaticSlidePreview slide={picture.cover.slide} format={picture.cover.format} index={0} count={picture.cover.count} />
            </span>
          ) : (
            <ImageIcon className="size-3.5 text-muted-foreground" />
          )}
        </span>
      ))}
      {/* Positioned as the pictures are (their edge, `PICTURE_EDGE`), so the count sits on top of the last one:
          without it the pictures drew over the count (Tyler, 5 Dec 2026: "this should be above"). */}
      <span className={cn(tile, "relative", pictures.length > 0 && "-ml-2.5", "text-[11px] font-medium text-foreground tabular-nums")}>
        {count.toLocaleString("en-US")}
      </span>
    </span>
  )
}

const PROJECT_NOUN = { one: "project", many: "projects" }
const nameOf = (row: { name: string }) => row.name

type ProjectColumn = "project" | "count" | "edited"
const PROJECT_COLUMNS: readonly ProjectColumn[] = ["project", "count", "edited"]

/**
 * An editor's first screen: a row per project holding at least one of what
 * it makes, then No project last whatever the sort. One click shows the
 * project on the right, a double click opens its list (`&project=<id>`).
 */
function EditorProjects({ search, frame }: { search: EditorSearch; frame: CrmFrame }) {
  const { editor } = search
  const items = EDITOR_ITEMS[editor]
  const setListSearch = useListSearchNavigate()
  const read = useLoad(() => loadEditorProjects(editor), getEditorsErrorMessage, { remember: `content-editor-projects-${editor}` })
  const q = search.q ?? ""
  const { sort, direction, toggleSort, usualSort, resetSort } = useRememberedTableSort<ProjectColumn>(
    `content-editor-projects-${editor}`,
    PROJECT_COLUMNS,
    { sort: "edited", direction: "desc" },
    (column) => (column === "project" ? "asc" : "desc")
  )
  const rows = React.useMemo(() => {
    const needle = q.trim().toLowerCase()
    const sign = direction === "asc" ? 1 : -1
    const value = (row: EditorProjectRow): number | string =>
      sort === "project" ? row.name.toLowerCase() : sort === "count" ? row.count : row.editedAt
    return (read.data ?? [])
      .filter((row) => !needle || row.name.toLowerCase().includes(needle))
      .sort((a, b) => {
        // No project stays last whatever the sort, as the trackers' does.
        const unfiled = Number(a.id === NO_PROJECT) - Number(b.id === NO_PROJECT)
        if (unfiled) return unfiled
        const left = value(a)
        const right = value(b)
        const order = typeof left === "number" ? left - Number(right) : left.localeCompare(String(right))
        return order * sign || a.name.localeCompare(b.name)
      })
  }, [direction, q, read.data, sort])
  const openRow = (read.data ?? []).find((row) => row.id === search.open) ?? null
  const openList = (id: string) => setListSearch({ project: id, open: undefined, q: undefined, page: undefined })
  const refresh = async () => read.setData(await loadEditorProjects(editor))
  const work = useRecordWork({ describeError: getEditorsErrorMessage, refresh })
  const { list, shown, pager } = useLocalList({
    noun: PROJECT_NOUN,
    rows,
    nameOf,
    search,
    known: openRow !== null,
    filterKey: q,
    sortKey: `${sort}|${direction}`,
    work,
    describeError: getEditorsErrorMessage,
  })
  const actionsOf = (row: EditorProjectRow): RecordAction[] => [
    { tick: "open", label: `Open ${items.many}`, icon: FolderOpenIcon, primary: true, act: () => openList(row.id) },
  ]

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    middle: (
      <RecordsList<EditorProjectRow, ProjectColumn>
        name="content-editor-projects"
        list={list}
        rows={shown}
        heading={{ icon: EDITOR_ICONS[editor], label: EDITOR_LABELS[editor] }}
        search={{ value: q, label: "Search projects by name" }}
        primary={<NewInEditor editor={editor} project={NO_PROJECT} />}
        main={{
          key: "project",
          label: "Project",
          cell: (row) => ({
            // The project's own picture (`project-and-flow-pictures.md`); No project has none. What it holds stands in
            // the count's column.
            lead: row.id === NO_PROJECT ? undefined : <ProjectPictureTile projectId={row.id} name={row.name} size="sm" />,
            name: row.name,
            narrow: `${countText(row.count, editor)} · ${listTimeText(row.editedAt)}`,
          }),
        }}
        columns={[
          {
            key: "count",
            label: items.title,
            className: cn(TIGHT_COLUMN, FIGURE_CLASS),
            cellClassName: "tabular-nums",
            cell: (row) => <PictureStack pictures={row.pictures} count={row.count} />,
          },
          { key: "edited", label: "Last edited", className: cn(TIGHT_COLUMN, FIGURE_CLASS), cell: (row) => <When at={row.editedAt} /> },
        ]}
        sort={sort}
        direction={direction}
        onSort={toggleSort}
        usualSort={usualSort}
        onSortReset={resetSort}
        actions={actionsOf}
        rowIcons={["open"]}
        onEnter={openList}
        instead={
          read.data ? undefined : read.error ? (
            <ErrorRow message={read.error} onRetry={read.retry} className="p-4" />
          ) : (
            <LoadingRow label="Reading your projects" />
          )
        }
        empty={
          q.trim() ? (
            <NoMatches words={q} noun="projects" onClear={() => setListSearch({ q: undefined, page: undefined })} />
          ) : (
            <InView>{`No ${items.many} yet. Click New ${items.one} to make one.`}</InView>
          )
        }
        pager={pager}
      />
    ),
    right: {
      label: "Project",
      showLabel: "Show the project",
      content: openRow ? (
        <ProjectSummary key={openRow.id} editor={editor} row={openRow} actions={actionsOf(openRow)} />
      ) : (
        <EmptyRecord
          title="Project"
          icon={<FolderIcon aria-hidden />}
          line={read.error ?? (q.trim() ? NO_MATCH_LINE : rows.length ? "Click a project to see it here." : `Make a ${items.one} to see its project here.`)}
          loading={!read.data || rows.length > 0}
          hideLabel="Hide the project"
        />
      ),
    },
  })
}

/** One project on the right: how many it holds, then its last five, each opening its editor. */
function ProjectSummary({ editor, row, actions }: { editor: EditorKey; row: EditorProjectRow; actions: RecordAction[] }) {
  const items = EDITOR_ITEMS[editor]
  const ProjectIcon = EDITOR_ICONS[editor]
  const openInEditor = useOpenInEditor(editor)
  const read = useLoad(() => loadEditorItems(editor, row.id), getEditorsErrorMessage, { keys: [editor, row.id, row.editedAt] })
  return (
    <RecordFrame
      // The project's own picture beside its name, and no count under it, as every project's right panel (Tyler,
      // 3 Dec 2026: "there are other right panel header that has the same issue. make sure they all follow the
      // same ui"). No project keeps the folder.
      avatar={
        row.id === NO_PROJECT ? (
          <FolderIcon aria-hidden className="size-5 text-muted-foreground" />
        ) : (
          <ProjectPictureTile projectId={row.id} name={row.name} size="avatar" />
        )
      }
      title={row.name}
      hideLabel="Hide the project"
      body={
        <>
          <RecordDetails storageId="content-editor-project-details">
            <PropertyRows>
              <PropertyFact icon={<ProjectIcon />} label={items.title} value={row.count.toLocaleString("en-US")} />
              <PropertyFact icon={<HistoryIcon />} label="Last edited" value={<When at={row.editedAt} />} />
            </PropertyRows>
          </RecordDetails>
          <PanelCard icon={<ClockIcon />} storageId={`editor-project-${editor}-latest`} title={`Last ${items.many}`} meta={Math.min(5, row.count)}>
            {read.error ? (
              <ErrorRow message={read.error} onRetry={read.retry} />
            ) : !read.data ? (
              <LoadingRow label={`Reading its ${items.many}`} />
            ) : (
              <ul className="grid gap-0.5">
                {read.data.items.slice(0, 5).map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      className="-mx-1.5 flex w-[calc(100%+0.75rem)] min-w-0 items-center gap-2 rounded-md px-1.5 py-1 text-left hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                      onClick={() => read.data?.projectId && openInEditor(read.data.projectId, item.id)}
                    >
                      <SmallDraftPicture id={item.id} picture={item.picture} width={48} />
                      <span className="grid min-w-0 flex-1">
                        {/* Two lines before "…", as a card on Content takes (`archive.md`). */}
                        <span className="line-clamp-2 text-sm leading-snug break-words">{item.name}</span>
                        <span className="text-xs break-words text-muted-foreground">{item.line}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </PanelCard>
        </>
      }
      footer={<RecordFooter kind="content-editor-project" defaults={["open"]} label="More for this project" actions={actions} />}
    />
  )
}

type ItemColumn = "name" | "edited"
const ITEM_COLUMNS: readonly ItemColumn[] = ["name", "edited"]
const KIND_CHOICES = ["all", ...VIDEO_LIST_KINDS] as const
const STAGE_CHOICES = ["all", ...VIDEO_STATUSES] as const
const NO_COPIES: ReadonlySet<string> = new Set()

/**
 * One project's videos, carousels or thumbnails, or No project's. One click
 * shows one on the right, a double click opens it in its editor.
 *
 * The videos have the controls of a project's Content (Tyler, 20 Dec 2026:
 * "The project content dashboard control panel has a lot of features we can
 * duplicate to the video editor content dashboard", picking all four): What
 * kind, Status, Filter with Biggest first, and Select, in the ⋮ and on
 * right-click, whose menu is Content's own (`useDraftActions`). They work by
 * Content's rules, less what a list of one project's videos has no use for:
 * Carousels and Images, Most viewed and Group.
 */
function EditorItems({ search, frame }: { search: EditorSearch & { project: string }; frame: CrmFrame }) {
  const { editor, project } = search
  const words = EDITOR_ITEMS[editor]
  const one = words.title.slice(0, -1)
  const navigate = useNavigate()
  const setListSearch = useListSearchNavigate()
  const setOpen = useOpenRecord()
  const openInEditor = useOpenInEditor(editor)
  const read = useLoad(() => loadEditorItems(editor, project), getEditorsErrorMessage, { remember: `content-editor-items-${editor}-${project}` })
  const q = search.q ?? ""
  const { sort, direction, toggleSort, usualSort, resetSort } = useRememberedTableSort<ItemColumn>(
    `content-editor-items-${editor}`,
    ITEM_COLUMNS,
    { sort: "edited", direction: "desc" },
    (column) => (column === "name" ? "asc" : "desc")
  )
  const projectId = read.data?.projectId ?? null
  // Every editor's list has Grid and List, as a project's Content tab has (Tyler, 9 Dec 2026: "THumbnail dashboard
  // needs grid view", then of the video list: "this is missing grid view"); a grid to begin with, remembered in
  // this browser for each editor on its own.
  const [layout, setLayout] = useListLayout(`content-editor-${editor}-layout`, "grid")
  const grid = layout === "grid"

  // The picked one as a project's Content tab shows it on the right, read once the list knows the project's id.
  const drafts = useLoad(() => (projectId ? loadEditorDrafts(projectId) : Promise.resolve(null)), getEditorsErrorMessage, { keys: [projectId] })
  const draftOf = React.useMemo(
    () => (drafts.data ? new Map(projectDrafts(drafts.data, [editor]).map((draft) => [draft.id, draft])) : null),
    [drafts.data, editor]
  )

  // What kind and Status hold what was last picked, on every project, as Content's do; one in the address wins.
  const isVideo = editor === "video"
  const [lastKind, setLastKind] = useRememberedChoice<(typeof KIND_CHOICES)[number]>("content-editor-video-kind", "all", KIND_CHOICES)
  const [lastStage, setLastStage] = useRememberedChoice<(typeof STAGE_CHOICES)[number]>("content-editor-video-status", "all", STAGE_CHOICES)
  const kind = isVideo ? (search.only ?? (lastKind === "all" ? undefined : lastKind)) : undefined
  const stage = isVideo ? (search.stage ?? (lastStage === "all" ? undefined : lastStage)) : undefined
  const biggest = isVideo && search.first === "biggest"
  // The videos with a posting copy of the kind picked, so a wide one with a tall copy is in Shorts too.
  const copies = useLoad(
    async () =>
      projectId && kind
        ? { kind, of: new Set((await loadArchiveItems({ projectId, kind })).items.flatMap((item) => (item.owner?.startsWith("video:") ? [item.owner.slice("video:".length)] : []))) }
        : null,
    getArchiveErrorMessage,
    { keys: [projectId, kind] }
  )
  // Without them a video still shows under its own shape, so a read that failed leaves the list standing.
  const withCopy = !kind || copies.error ? NO_COPIES : copies.data?.kind === kind ? copies.data.of : null
  /** A kind or status is picked, and what it is picked by is still being read. */
  const sorting = Boolean((kind || stage) && (!draftOf || !withCopy))
  const videoIds = biggest ? (read.data?.items ?? []).map((row) => row.id) : []
  const sizes = useLoad(() => (videoIds.length ? loadArchiveSizes(videoIds) : Promise.resolve(null)), getArchivedErrorMessage, {
    keys: [biggest, videoIds.join(",")],
  })
  const bytes = biggest ? sizes.data : null

  const rows = React.useMemo(() => {
    const needle = q.trim().toLowerCase()
    const sign = direction === "asc" ? 1 : -1
    const listed = (read.data?.items ?? [])
      .filter((row) => !needle || row.name.toLowerCase().includes(needle))
      .filter((row) => {
        if (!kind && !stage) return true
        const draft = draftOf?.get(row.id)
        return draft?.kind === "video" && withCopy ? fitsVideoList(draft, { only: kind, stage }, withCopy) : false
      })
      .sort((a, b) => (sort === "name" ? a.name.localeCompare(b.name) : a.editedAt.localeCompare(b.editedAt)) * sign || a.name.localeCompare(b.name))
    return bytes ? listed.sort((a, b) => (bytes[b.id] ?? 0) - (bytes[a.id] ?? 0)) : listed
  }, [bytes, direction, draftOf, kind, q, read.data, sort, stage, withCopy])
  // Grid stands under its statuses, in the order the list has under each. Carousels have the same statuses; a
  // thumbnail has none of its own, so its list has no heading.
  const statusOf = (row: EditorItemRow) => draftOf?.get(row.id)?.status
  const groups =
    grid && editor !== "thumbnail" && draftOf
      ? VIDEO_STATUSES.map((status) => ({ key: status, label: CONTENT_STATUS_LABELS[status], has: (row: EditorItemRow) => statusOf(row) === status }))
      : undefined
  // A page holds whole groups, and the first card drawn is the one that opens.
  const sorted = groups ? groups.flatMap((group) => rows.filter(group.has)) : rows

  const narrowed = Boolean(q.trim() || kind || stage)
  const openDraft = (search.open && draftOf?.get(search.open)) || null
  /** After a change: the list and what its cards and panel show, together. */
  const refresh = async () => {
    const [items, nextDrafts] = await Promise.all([loadEditorItems(editor, project), projectId ? loadEditorDrafts(projectId) : null])
    read.setData(items)
    drafts.setData(nextDrafts)
    copies.retry()
  }
  const work = useRecordWork({ describeError: getEditorsErrorMessage, refresh })
  const { list, shown, pager } = useLocalList({
    noun: { one: words.one, many: words.many },
    rows: sorted,
    nameOf,
    search,
    // Until they are read nobody knows, and the one in the address is kept.
    known: !draftOf || openDraft !== null,
    filterKey: [kind, stage, q].join("|"),
    sortKey: [sort, direction, biggest].join("|"),
    work,
    describeError: getEditorsErrorMessage,
  })
  /** An Archived video has no files left for its editor, so it only shows on the right (archived-videos.md). */
  const enter = (id: string) => {
    if (draftOf?.get(id)?.status === "archived") list.open(id)
    else if (projectId) openInEditor(projectId, id)
  }
  const draftActions = useDraftActions({
    work,
    list,
    onOpen: (draft) => enter(draft.id),
    onMakeThumbnail: (draft) =>
      projectId && void navigate({ to: "/admin/thumbnails/$projectId", params: { projectId }, search: { video: draft.id } }),
    onAnotherLanguage: (draft) =>
      projectId && void navigate({ to: "/admin/video-editor/$projectId", params: { projectId }, search: { video: draft.id, panel: "translate" } }),
    // No project has no page of its own, so nowhere to put anything back from.
    bin: project !== NO_PROJECT,
  })
  const tickedDrafts = list.ticked.flatMap((id) => draftOf?.get(id) ?? [])
  const backLabel = "Back to projects"
  const readError = read.error ?? (read.data ? drafts.error : null)
  const waiting = !read.data || sorting || (grid && !draftOf && projectId !== null)

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    middle: (
      <RecordsList<EditorItemRow, ItemColumn>
        name={`content-editor-${editor}-items`}
        list={list}
        rows={shown}
        tabs={
          // The name takes what the controls leave, so on a phone it shortens and the buttons stay in reach.
          <span className="flex min-w-0 flex-1 basis-0 items-center gap-1">
            <Hint label={backLabel}>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={backLabel}
                // Back on the table with this project picked.
                onClick={() => void navigate({ to: "/admin/projects", search: { editor, open: project } })}
              >
                <ArrowLeftIcon className="size-4" />
              </Button>
            </Hint>
            <h2 className="min-w-0 truncate text-[0.891rem] font-medium">{read.data?.name ?? EDITOR_LABELS[editor]}</h2>
          </span>
        }
        search={{ value: q, label: `Search ${words.many} by name` }}
        filter={
          isVideo ? (
            <FilterPopover count={biggest ? 1 : 0} onClear={() => setListSearch({ first: undefined, page: undefined })} save={null}>
              <div className="grid grid-cols-[6rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2">
                <FilterRow
                  id="editor-video-sort"
                  label="Sort"
                  value={biggest ? "biggest" : undefined}
                  // The order a click on one of List's headings left, which Grid keeps too.
                  anyLabel={
                    sort === "name" ? (direction === "asc" ? "Name, A to Z" : "Name, Z to A") : direction === "desc" ? "Newest first" : "Oldest first"
                  }
                  options={[["biggest", "Biggest first"]]}
                  onChange={(next) => setListSearch({ first: next === "biggest" ? next : undefined, page: undefined })}
                />
              </div>
            </FilterPopover>
          ) : undefined
        }
        view={
          isVideo ? (
            <>
              <VideoKindMenu
                value={kind ?? "all"}
                onPick={(next) => {
                  setLastKind(next)
                  setListSearch({ only: next === "all" ? undefined : next, page: undefined })
                }}
              />
              <StatusMenu
                statuses={VIDEO_STATUSES}
                value={stage ?? "all"}
                onPick={(next) => {
                  setLastStage(next)
                  setListSearch({ stage: next === "all" ? undefined : next, page: undefined })
                }}
              />
            </>
          ) : undefined
        }
        primary={<NewInEditor editor={editor} project={project} />}
        main={{
          key: "name",
          label: one,
          cell: (row) => ({
            lead: <SmallDraftPicture id={row.id} picture={row.picture} width={48} />,
            name: row.name,
            line: row.line,
            narrow: `${row.line} · ${listTimeText(row.editedAt)}`,
          }),
        }}
        columns={[{ key: "edited", label: "Last edited", className: cn(TIGHT_COLUMN, FIGURE_CLASS), cell: (row) => <When at={row.editedAt} /> }]}
        sort={sort}
        direction={direction}
        onSort={(column) => {
          toggleSort(column)
          // A heading's order takes over from Biggest first.
          if (biggest) setListSearch({ first: undefined, page: undefined })
        }}
        usualSort={usualSort}
        onSortReset={resetSort}
        groups={groups}
        actions={(row) => {
          const draft = draftOf?.get(row.id)
          return draft ? draftActions.actionsFor(draft) : []
        }}
        rowIcons={["editor"]}
        bulk={
          isVideo
            ? {
                actions: [
                  // Select hides each card's status, so it goes too and Archived shows.
                  ...draftActions.archiveThese(tickedDrafts, () => list.toggleSelecting()),
                  draftActions.deleteThese(tickedDrafts),
                ],
              }
            : null
        }
        onEnter={enter}
        grid={{
          layout,
          onLayout: setLayout,
          columns: CARD_WIDTH,
          card: (row) => {
            const draft = draftOf?.get(row.id)
            return draft ? <DraftCardFace draft={draft} /> : null
          },
        }}
        notice={
          // Biggest first says it is measuring, and why the order did not change if it could not, as Content's does.
          videoIds.length && !sizes.data ? sizes.error ? <ErrorRow message={sizes.error} onRetry={sizes.retry} /> : "Measuring the videos…" : undefined
        }
        instead={
          !waiting ? undefined : readError ? (
            <ErrorRow message={readError} onRetry={read.error ? read.retry : drafts.retry} className="p-4" />
          ) : (
            <LoadingRow label={`Reading its ${words.many}`} />
          )
        }
        empty={
          narrowed ? (
            <NoMatches
              words={q}
              noun={words.many}
              onClear={() => {
                setLastKind("all")
                setLastStage("all")
                setListSearch({ q: undefined, only: undefined, stage: undefined, page: undefined })
              }}
            />
          ) : (
            <InView>{`No ${words.many} here yet. Click New ${words.one} to make one.`}</InView>
          )
        }
        pager={pager}
      />
    ),
    right: {
      label: one,
      showLabel: `Show the ${words.one}`,
      // The same panel a project's Content tab draws for a draft (Tyler, 3 Dec 2026: "just have 2 panel share
      // the same new one"), the No project's drafts included, which have no Content tab.
      content:
        openDraft && projectId ? (
          <DraftPanel projectId={projectId} draft={openDraft} actions={draftActions} work={work} onShowDraft={setOpen} />
        ) : read.data && !read.data.items.length ? (
          // An empty list keeps its project's header, the folder and "No project" for No project, as the table's
          // right panel draws it; the middle already says how to make one, so this side does not say it again.
          <RecordFrame
            avatar={
              project === NO_PROJECT ? (
                <FolderIcon aria-hidden className="size-5 text-muted-foreground" />
              ) : (
                <ProjectPictureTile projectId={project} name={read.data.name} size="avatar" />
              )
            }
            title={read.data.name}
            hideLabel={`Hide the ${words.one}`}
            body={<p className="py-3 text-sm text-muted-foreground">No {words.many} in it yet.</p>}
          />
        ) : (
          <EmptyRecord
            title={one}
            icon={<FolderIcon aria-hidden />}
            line={readError ?? (rows.length ? `Click a ${words.one} to see it here.` : NO_MATCH_LINE)}
            loading={!readError && (waiting || rows.length > 0)}
            hideLabel={`Hide the ${words.one}`}
          />
        ),
    },
  })
}
