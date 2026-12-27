import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import {
  ArrowLeftIcon,
  ArrowUpRightIcon,
  FilmIcon,
  FolderIcon,
  FolderOpenIcon,
  GalleryHorizontalIcon,
  ImageIcon,
  Loader2Icon,
  PlusIcon,
  type LucideIcon,
  ClockIcon,
} from "lucide-react"

import { NewCarouselPopover } from "@/components/carousel-studio/new-carousel-dialog"
import { StaticSlidePreview } from "@/components/carousel-studio/slide-layer"
import { useCrmFrame, type CrmFrame } from "@/components/crm/crm-frame"
import { CrmRowMenu } from "@/components/crm/crm-row"
import { CrmTable, CrmTableRow, MainCell } from "@/components/crm/crm-table"
import { EmptyRecord, FooterState, RecordFrame } from "@/components/crm/record-frame"
import { EnterCardsOnDoubleClick, EnterOnDoubleClick, rowMark } from "@/components/content-app/enter-on-double-click"
import { CARD_GROUPS, CardGroup } from "@/components/content-app/content-grid"
import { DraftCard } from "@/components/content-app/draft-grid-card"
import { ContentLayoutSwitch, projectDrafts, useContentLayout } from "@/components/content-app/content-layout"
import { DraftPanel } from "@/components/content-app/draft-panel"
import { PICTURE_EDGE, SmallDraftPicture } from "@/components/content-app/small-draft-picture"
import { StatusMenu, VideoKindMenu } from "@/components/content-app/content-kind-menu"
import { useDraftActions } from "@/components/content-app/draft-actions"
import { FilterRow } from "@/components/content-app/filter-row"
import { ListHeader } from "@/components/content-app/list-header"
import { TIGHT_COLUMN } from "@/components/content-app/tight-column"
import { FilterPopover } from "@/components/shared/filter-popover"
import { SelectedMenu, SelectedMenuRow } from "@/components/shared/mass-select"
import { PanelCard } from "@/components/shared/panel-card"
import { RightCoverProvider } from "@/components/shared/notes/page-cover"
import { middleGutterClassName, MiddleHeading, PanelReopenButton, ThreePanels } from "@/components/shared/three-panels"
import { Hint } from "@/components/social/hint"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { ScrollArea } from "@/components/ui/scroll-area"
import { TableCell } from "@/components/ui/table"
import { NewVideoPopover } from "@/components/video-editor/new-video-popover"
import { ThumbnailPreview } from "@/components/video-thumbnails/thumbnail-layer"
import {
  editorProjectIdFor,
  getEditorsErrorMessage,
  loadEditorDrafts,
  loadEditorItems,
  loadEditorProjects,
  newThumbnailIn,
} from "@/lib/api/content-app/editors"
import {
  EDITOR_ITEMS,
  EDITOR_LABELS,
  fitsVideoList,
  NO_PROJECT,
  readEditorSearch,
  VIDEO_LIST_KINDS,
  type EditorStackPicture,
  type EditorKey,
  type EditorProjectRow,
  type EditorSearch,
} from "@/lib/content-app/editors"
import { byStatus } from "@/lib/content-app/by-status"
import { loadArchiveItems, getArchiveErrorMessage } from "@/lib/api/archive/items"
import { getArchivedErrorMessage, loadArchiveSizes } from "@/lib/api/video/archived-videos"
import { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import { narrowerThan, useBoxWidth } from "@/lib/content-app/use-box-width"
import { formatRelativeTime } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"
import { useLoad } from "@/lib/hooks/use-load"
import { useListSearchNavigate, useOpenRecord } from "@/lib/nav/list-search"
import { useRememberedChoice } from "@/lib/remembered-choice"
import { PROJECTS_DASHBOARD_LAYOUT_KEY } from "@/lib/social/panel-keys"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"
import { VIDEO_STATUSES } from "@/lib/video/project-videos"
import { ProjectPictureTile } from "@/components/content-app/record-picture"

/** Where an editor's list remembers its place in this browser: the row open and the project in. */
const EDITORS_PLACE_KEY = "content-editors-place"

/** Each editor's icon, in the list's heading and the New button. */
const EDITOR_ICONS: Record<EditorKey, LucideIcon> = { video: FilmIcon, carousel: GalleryHorizontalIcon, thumbnail: ImageIcon }

/** Under this width the figure columns hide and a row says them under its name (`@lg`, 32rem). */
const COLUMNS_FROM_PX = 512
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
 *
 * The widths are the Projects dashboard's own, so the panels do not jump as
 * the Editors block's row is picked.
 */
export function EditorsPage({ search: given, left, coverUrl }: { search: EditorSearch; left: React.ReactNode; coverUrl: string | null }) {
  // Read again here: the router hands down the address's other keys beside the checked ones.
  const search = readEditorSearch(given) ?? { editor: given.editor }
  const view = search.project ? `project:${search.project}` : "list"
  const { place, frame, setRightSpot } = useCrmFrame<string>(`${search.editor}:${view}`)
  const recordLabel = place?.rightLabel ?? (search.project ? EDITOR_ITEMS[search.editor].title.slice(0, -1) : "Project")
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <RightCoverProvider value={coverUrl}>
        <ThreePanels
          layoutKey={PROJECTS_DASHBOARD_LAYOUT_KEY}
          place={{ key: EDITORS_PLACE_KEY, search, ids: place?.ids ?? [], ready: place !== null, section: `${search.editor}:${view}` }}
          showMiddleFor={`${search.editor}:${view}|${place?.showMiddleFor ?? ""}`}
          showRightFor={place?.showRightFor}
          reopenInHeader
          left={{ label: "Projects", showLabel: "Show the Projects page", content: left }}
          middle={{
            label: EDITOR_LABELS[search.editor],
            content: (
              <div className={`@container flex h-full min-h-0 flex-col overflow-hidden bg-card ${middleGutterClassName}`}>
                {search.project ? (
                  <EditorItems key={`${search.editor}:${search.project}`} search={{ ...search, project: search.project }} frame={frame} />
                ) : (
                  <EditorProjects key={search.editor} search={search} frame={frame} />
                )}
              </div>
            ),
          }}
          right={{
            label: recordLabel,
            showLabel: place?.rightShowLabel ?? `Show the ${recordLabel.toLowerCase()}`,
            content: <div ref={setRightSpot} className="flex h-full min-h-0 flex-col" />,
          }}
        />
      </RightCoverProvider>
    </div>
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
    <Button type="button" onClick={press} aria-busy={busy || undefined}>
      {busy ? <Loader2Icon className="animate-spin" /> : <PlusIcon />}
      <span className="@max-xl:sr-only">{words}</span>
    </Button>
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
  const setOpen = useOpenRecord()
  const read = useLoad(() => loadEditorProjects(editor), getEditorsErrorMessage, { remember: `content-editor-projects-${editor}` })
  const q = search.q ?? ""
  const { sort, direction, toggleSort } = useRememberedTableSort<ProjectColumn>(
    `content-editor-projects-${editor}`,
    PROJECT_COLUMNS,
    { sort: "edited", direction: "desc" },
    (column) => (column === "project" ? "asc" : "desc")
  )
  const [listBox, listWidth] = useBoxWidth()
  const onPhone = narrowerThan(listWidth, COLUMNS_FROM_PX)
  const [rightClick, setRightClick] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const [pressedId, setPressedId] = React.useState<string>()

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
  const ids = rows.map((row) => row.id)
  const openRow = rows.find((row) => row.id === search.open) ?? null

  // The right panel is never empty: the first row opens while none of the table's is.
  const firstId = rows[0]?.id
  const openInList = Boolean(search.open && ids.includes(search.open))
  React.useEffect(() => {
    if (firstId && !openInList) setListSearch({ open: firstId })
  }, [firstId, openInList, setListSearch])
  const pick = (id: string) => {
    setPressedId(id)
    setOpen(id)
  }
  const openList = (id: string) => setListSearch({ project: id, open: undefined, q: undefined })

  const header = (
    <ListHeader
      tabs={<MiddleHeading icon={EDITOR_ICONS[editor]} label={EDITOR_LABELS[editor]} />}
      end={<PanelReopenButton side="right" label="Show the project" />}
      menuLabel="More for projects"
      search={{
        name: "editor-project-search",
        label: "Search projects by name",
        placeholder: "Search projects",
        value: q,
        onChange: (text) => setListSearch({ q: text.trim() ? text : undefined }),
      }}
      massSelect={null}
      primary={<NewInEditor editor={editor} project={NO_PROJECT} />}
    />
  )

  const middle = !read.data ? (
    <>
      {header}
      {read.error ? <ErrorRow message={read.error} onRetry={read.retry} className="p-4" /> : <LoadingRow label="Reading your projects" />}
    </>
  ) : (
    <>
      {header}
      {/* The box whose width says whether any column shows; it takes no room of its own. */}
      <div ref={listBox} aria-hidden className="h-0 w-full shrink-0" />
      <EnterOnDoubleClick onEnter={openList}>
        <CrmTable<ProjectColumn>
          columns={[
            { key: "project", label: "Project", column: "main", className: "min-w-40" },
            { key: "count", label: items.title, column: "meta", className: cn(TIGHT_COLUMN, FIGURE_CLASS) },
            { key: "edited", label: "Last edited", column: "meta", className: cn(TIGHT_COLUMN, FIGURE_CLASS) },
            // The open buttons' column, drawn here so the header has as many cells as a row: the table's own
            // actions column added an empty cell after these, and the header's grey band stopped a column short
            // (Tyler, 3 Dec 2026: "gap error"). Hidden name, as the tracker tables' end column.
            { key: "open", sortable: false, column: "meta", className: cn(TIGHT_COLUMN, "w-px"), label: <span className="sr-only">Open</span> },
          ]}
          sort={sort}
          direction={direction}
          onSort={toggleSort}
          actions={false}
          select={null}
          empty={rows.length > 0 ? null : q ? "No projects match that." : `No ${items.many} yet. Click ${`New ${items.one}`} to make one.`}
        >
          {rows.map((row) => (
            <CrmTableRow
              key={row.id}
              open={row.id === search.open}
              label={row.name}
              tick={null}
              onOpen={() => pick(row.id)}
              cog={false}
              onRightClick={(x, y) => setRightClick({ id: row.id, x, y })}
            >
              <MainCell
                // The project's own picture (`project-and-flow-pictures.md`); No project has none. What it holds stands in
                // the count's column.
                lead={row.id === NO_PROJECT ? undefined : <ProjectPictureTile projectId={row.id} name={row.name} size="sm" />}
                name={row.name}
                line={onPhone ? `${countText(row.count, editor)} · ${formatRelativeTime(row.editedAt)}` : undefined}
              >
                <span hidden {...rowMark(row.id)} />
              </MainCell>
              <TableCell column="mutedMeta" className={cn(TIGHT_COLUMN, "tabular-nums", FIGURE_CLASS)}>
                <PictureStack pictures={row.pictures} count={row.count} />
              </TableCell>
              <TableCell column="mutedMeta" className={cn(TIGHT_COLUMN, FIGURE_CLASS)}>
                {formatRelativeTime(row.editedAt)}
              </TableCell>
              <TableCell column="actions" className={cn(TIGHT_COLUMN, "text-right")}>
                <Hint label={`Open ${items.many}`}>
                  <Button type="button" variant="ghost" size="icon-sm" aria-label={`Open ${row.name}'s ${items.many}`} onClick={() => openList(row.id)}>
                    <FolderOpenIcon className="size-4" />
                  </Button>
                </Hint>
              </TableCell>
            </CrmTableRow>
          ))}
        </CrmTable>
      </EnterOnDoubleClick>
      {rightClick ? (
        <CrmRowMenu
          key={`${rightClick.id}-${rightClick.x}-${rightClick.y}`}
          at={rightClick}
          massSelect={null}
          items={[{ label: `Open ${items.many}`, icon: <FolderOpenIcon className="size-4" />, onSelect: () => openList(rightClick.id) }]}
          onClose={() => setRightClick(null)}
        />
      ) : null}
    </>
  )

  return frame({
    ids,
    showMiddleFor: q,
    showRightFor: pressedId && pressedId === search.open ? pressedId : undefined,
    middle,
    right: {
      label: "Project",
      showLabel: "Show the project",
      content: openRow ? (
        <ProjectSummary key={openRow.id} editor={editor} row={openRow} onOpen={() => openList(openRow.id)} />
      ) : (
        <EmptyRecord
          title="Project"
          icon={<FolderIcon aria-hidden />}
          line={read.error ?? (rows.length ? "Click a project to see it here." : `Make a ${items.one} to see its project here.`)}
          loading={!read.data || Boolean(firstId)}
          hideLabel="Hide the project"
        />
      ),
    },
  })
}

/** One project on the right: how many it holds, then its last five, each opening its editor. */
function ProjectSummary({ editor, row, onOpen }: { editor: EditorKey; row: EditorProjectRow; onOpen: () => void }) {
  const items = EDITOR_ITEMS[editor]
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
        <div className="grid grid-cols-[minmax(0,1fr)]">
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
        </div>
      }
      footer={
        <>
          <FooterState>
            <span className="text-muted-foreground">Edited {formatRelativeTime(row.editedAt)}</span>
          </FooterState>
          <Button type="button" onClick={onOpen}>
            <FolderOpenIcon />
            Open {items.many}
          </Button>
        </>
      }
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
 * Carousels and Pictures, Most viewed and Group.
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
  const { sort, direction, toggleSort } = useRememberedTableSort<ItemColumn>(
    `content-editor-items-${editor}`,
    ITEM_COLUMNS,
    { sort: "edited", direction: "desc" },
    (column) => (column === "name" ? "asc" : "desc")
  )
  const [listBox, listWidth] = useBoxWidth()
  const onPhone = narrowerThan(listWidth, COLUMNS_FROM_PX)
  const [rightClick, setRightClick] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const [pressedId, setPressedId] = React.useState<string>()
  const projectId = read.data?.projectId ?? null
  // Every editor's list has Grid and List, as a project's Content tab has (Tyler, 9 Dec 2026: "THumbnail dashboard
  // needs grid view", then of the video list: "this is missing grid view"); a grid to begin with, remembered in
  // this browser for each editor on its own.
  const [layout, setLayout] = useContentLayout(`content-editor-${editor}-layout`)
  const grid = layout === "grid"

  // The picked one as a project's Content tab shows it on the right, read once the list knows the project's id.
  const [changes, setChanges] = React.useState(0)
  const drafts = useLoad(
    () => (projectId ? loadEditorDrafts(projectId) : Promise.resolve(null)),
    getEditorsErrorMessage,
    { keys: [projectId, changes] }
  )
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
    { keys: [projectId, kind, changes] }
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
  const narrowed = Boolean(q || kind || stage)
  const ids = rows.map((row) => row.id)
  const openRow = rows.find((row) => row.id === search.open) ?? null
  const openDraft = (openRow && draftOf?.get(openRow.id)) ?? null
  /** A change made on the right, such as a new name or a delete: the list and the panel read again. */
  const reread = () => {
    read.retry()
    setChanges((count) => count + 1)
  }

  // The first one drawn: Grid's go by status, so it waits until they are read.
  const statusGroups = byStatus(
    rows.flatMap((row) => draftOf?.get(row.id) ?? []),
    (draft) => draft.status
  )
  const firstId = grid && !drafts.error ? statusGroups[0]?.rows[0]?.id : rows[0]?.id
  const openInList = Boolean(search.open && ids.includes(search.open))
  React.useEffect(() => {
    if (firstId && !openInList) setListSearch({ open: firstId })
  }, [firstId, openInList, setListSearch])
  const pick = (id: string) => {
    setPressedId(id)
    setOpen(id)
  }
  /** An Archived video has no files left for its editor, so it only shows on the right (archived-videos.md). */
  const isArchived = (id: string) => draftOf?.get(id)?.status === "archived"
  const enter = (id: string) => (isArchived(id) ? pick(id) : projectId && openInEditor(projectId, id))

  // Select, for the videos: the ticks count only what shows, so nothing hidden by a filter is archived or deleted.
  const [selecting, setSelecting] = React.useState(false)
  const [ticked, setTicked] = React.useState<ReadonlySet<string>>(new Set())
  const tick = (id: string) =>
    setTicked((current) => {
      const next = new Set(current)
      if (!next.delete(id)) next.add(id)
      return next
    })
  const tickedDrafts = selecting ? rows.flatMap((row) => (ticked.has(row.id) ? (draftOf?.get(row.id) ?? []) : [])) : []
  // One Archived already is passed over, and a Draft is not counted: the window says why it stays as it is.
  const tickedVideos = tickedDrafts.filter((draft) => draft.status !== "archived")
  const toArchive = tickedVideos.filter((draft) => draft.status !== "draft").length
  const massSelect = isVideo
    ? {
        on: selecting,
        onToggle: () => {
          setTicked(new Set())
          setSelecting(!selecting)
        },
      }
    : null
  const draftActions = useDraftActions({
    massSelect,
    onOpen: (draft) => enter(draft.id),
    onMakeThumbnail: (draft) =>
      projectId && void navigate({ to: "/admin/thumbnails/$projectId", params: { projectId }, search: { video: draft.id } }),
    onAnotherLanguage: (draft) =>
      projectId && void navigate({ to: "/admin/video-editor/$projectId", params: { projectId }, search: { video: draft.id, panel: "translate" } }),
    onChanged: () => {
      setTicked(new Set())
      reread()
    },
    // No project has no page of its own, so nowhere to put anything back from.
    bin: project !== NO_PROJECT,
  })
  const openMenu = (id: string, x: number, y: number) => {
    const draft = draftOf?.get(id)
    if (isVideo) {
      if (draft) draftActions.openMenu(draft, x, y)
    } else setRightClick({ id, x, y })
  }
  const backLabel = "Back to projects"

  const header = (
    <ListHeader
      tabs={
        // The name takes what the controls leave, so on a phone it shortens and the ⋮ stays in reach.
        <span className="flex min-w-0 flex-1 basis-0 items-center gap-1">
          <PanelReopenButton side="left" label="Show the Projects page" />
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
      end={<PanelReopenButton side="right" label={`Show the ${one.toLowerCase()}`} />}
      menuLabel={`More for ${words.many}`}
      search={{
        name: "editor-item-search",
        label: `Search ${words.many} by name`,
        placeholder: `Search ${words.many}`,
        value: q,
        onChange: (text) => setListSearch({ q: text.trim() ? text : undefined }),
      }}
      choices={
        isVideo ? (
          <>
            <VideoKindMenu
              value={kind ?? "all"}
              onPick={(next) => {
                setLastKind(next)
                setListSearch({ only: next === "all" ? undefined : next })
              }}
            />
            <StatusMenu
              statuses={VIDEO_STATUSES}
              value={stage ?? "all"}
              onPick={(next) => {
                setLastStage(next)
                setListSearch({ stage: next === "all" ? undefined : next })
              }}
            />
          </>
        ) : undefined
      }
      selected={
        tickedDrafts.length ? (
          <SelectedMenu
            count={tickedDrafts.length}
            busy={false}
            onClear={() => setTicked(new Set())}
            main={(menu) => (
              <>
                {toArchive ? (
                  <SelectedMenuRow
                    onClick={() => {
                      menu.close()
                      // Select hides each card's status, so it goes too and Archived shows.
                      draftActions.askToArchive(tickedVideos, () => setSelecting(false))
                    }}
                  >
                    Archived · {toArchive} {plural(toArchive, "video")}
                  </SelectedMenuRow>
                ) : null}
                <SelectedMenuRow
                  className="text-destructive"
                  onClick={() => {
                    menu.close()
                    draftActions.askToDelete(tickedDrafts)
                  }}
                >
                  Delete {countText(tickedDrafts.length, editor)}
                </SelectedMenuRow>
              </>
            )}
            pages={{}}
          />
        ) : null
      }
      massSelect={massSelect}
      filter={
        isVideo ? (
          <FilterPopover count={biggest ? 1 : 0} onClear={() => setListSearch({ first: undefined })} save={null}>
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
                onChange={(next) => setListSearch({ first: next === "biggest" ? next : undefined })}
              />
            </div>
          </FilterPopover>
        ) : undefined
      }
      view={<ContentLayoutSwitch layout={layout} onChange={setLayout} />}
      primary={<NewInEditor editor={editor} project={project} />}
    />
  )

  const middle = !read.data ? (
    <>
      {header}
      {read.error ? <ErrorRow message={read.error} onRetry={read.retry} className="p-4" /> : <LoadingRow label={`Reading its ${words.many}`} />}
    </>
  ) : (
    <>
      {header}
      <div ref={listBox} aria-hidden className="h-0 w-full shrink-0" />
      {/* Biggest first says it is measuring, and why the order did not change if it could not, as Content's does. */}
      {videoIds.length && sizes.error ? (
        <ErrorRow message={sizes.error} onRetry={sizes.retry} className="p-4" />
      ) : videoIds.length && !sizes.data ? (
        <LoadingRow label="Measuring the videos" />
      ) : null}
      {grid || sorting ? (
        <ScrollArea className="min-h-0 flex-1">
          {!draftOf || sorting ? (
            drafts.error ? <ErrorRow message={drafts.error} onRetry={drafts.retry} className="p-4" /> : <LoadingRow label={`Reading its ${words.many}`} />
          ) : rows.length ? (
            <EnterCardsOnDoubleClick className={CARD_GROUPS}>
              {/* The table's order and search under each status, as a project's Content draws them. Carousels have the
                  same statuses; a thumbnail has none of its own, so its list has no heading. */}
              {statusGroups.map((group) => (
                <CardGroup key={group.status} status={editor === "thumbnail" ? undefined : group.status} count={group.rows.length}>
                  {group.rows.map((draft) => (
                    <DraftCard
                      key={draft.id}
                      draft={draft}
                      open={draft.id === search.open}
                      onOpen={() => pick(draft.id)}
                      onEnter={() => enter(draft.id)}
                      tick={selecting ? { ticked: ticked.has(draft.id), onToggle: () => tick(draft.id) } : null}
                      onRightClick={(x, y) => openMenu(draft.id, x, y)}
                    />
                  ))}
                </CardGroup>
              ))}
            </EnterCardsOnDoubleClick>
          ) : (
            <p className="p-4 text-sm text-muted-foreground">
              {narrowed ? `No ${words.many} match that.` : `No ${words.many} here yet. Click New ${words.one} to make one.`}
            </p>
          )}
        </ScrollArea>
      ) : (
      <EnterOnDoubleClick onEnter={(id) => (selecting ? undefined : enter(id))}>
        <CrmTable<ItemColumn>
          columns={[
            { key: "name", label: one, column: "main", className: "min-w-40" },
            { key: "edited", label: "Last edited", column: "meta", className: cn(TIGHT_COLUMN, FIGURE_CLASS) },
            // The open buttons' column, drawn here so the header has as many cells as a row: the table's own
            // actions column added an empty cell after these, and the header's grey band stopped a column short
            // (Tyler, 3 Dec 2026: "gap error"). Hidden name, as the tracker tables' end column.
            { key: "open", sortable: false, column: "meta", className: cn(TIGHT_COLUMN, "w-px"), label: <span className="sr-only">Open</span> },
          ]}
          sort={sort}
          direction={direction}
          onSort={(column) => {
            toggleSort(column)
            // A heading's order takes over from Biggest first.
            if (biggest) setListSearch({ first: undefined })
          }}
          actions={false}
          select={
            selecting && rows.length
              ? {
                  noun: words.many,
                  checked: tickedDrafts.length === rows.length ? true : tickedDrafts.length ? "indeterminate" : false,
                  onToggle: () => setTicked(new Set(tickedDrafts.length === rows.length ? [] : ids)),
                }
              : null
          }
          empty={rows.length > 0 ? null : narrowed ? `No ${words.many} match that.` : `No ${words.many} here yet. Click New ${words.one} to make one.`}
        >
          {rows.map((row) => (
            <CrmTableRow
              key={row.id}
              open={row.id === search.open}
              label={row.name}
              tick={selecting ? { shown: true, ticked: ticked.has(row.id), onToggle: () => tick(row.id) } : null}
              onOpen={() => (selecting ? tick(row.id) : pick(row.id))}
              cog={false}
              onRightClick={(x, y) => openMenu(row.id, x, y)}
            >
              <MainCell
                lead={<SmallDraftPicture id={row.id} picture={row.picture} width={48} />}
                name={row.name}
                line={onPhone ? `${row.line} · ${formatRelativeTime(row.editedAt)}` : row.line}
              >
                <span hidden {...rowMark(row.id)} />
              </MainCell>
              <TableCell column="mutedMeta" className={cn(TIGHT_COLUMN, FIGURE_CLASS)}>
                {formatRelativeTime(row.editedAt)}
              </TableCell>
              <TableCell column="actions" className={cn(TIGHT_COLUMN, "text-right")}>
                {isArchived(row.id) ? null : (
                  <Hint label={`Open in ${EDITOR_LABELS[editor]}`}>
                    <Button type="button" variant="ghost" size="icon-sm" aria-label={`Open ${row.name} in ${EDITOR_LABELS[editor]}`} onClick={() => enter(row.id)}>
                      <ArrowUpRightIcon className="size-4" />
                    </Button>
                  </Hint>
                )}
              </TableCell>
            </CrmTableRow>
          ))}
        </CrmTable>
      </EnterOnDoubleClick>
      )}
      {rightClick ? (
        <CrmRowMenu
          key={`${rightClick.id}-${rightClick.x}-${rightClick.y}`}
          at={rightClick}
          massSelect={null}
          items={[{ label: `Open in ${EDITOR_LABELS[editor]}`, icon: <ArrowUpRightIcon className="size-4" />, onSelect: () => enter(rightClick.id) }]}
          onClose={() => setRightClick(null)}
        />
      ) : null}
      {draftActions.elements}
    </>
  )

  return frame({
    ids,
    showMiddleFor: q,
    showRightFor: pressedId && pressedId === search.open ? pressedId : undefined,
    middle,
    right: {
      label: one,
      showLabel: `Show the ${one.toLowerCase()}`,
      // The same panel a project's Content tab draws for a draft (Tyler, 3 Dec 2026: "just have 2 panel share
      // the same new one"), the No project's drafts included, which have no Content tab.
      content: openRow && openDraft && projectId ? (
        <DraftPanel
          projectId={projectId}
          draft={openDraft}
          onOpen={() => enter(openDraft.id)}
          onShowDraft={pick}
          onChanged={reread}
          onDeleted={reread}
          bin={project !== NO_PROJECT}
          collapse
        />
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
          hideLabel={`Hide the ${one.toLowerCase()}`}
          body={<p className="p-3 text-sm text-muted-foreground">No {words.many} in it yet.</p>}
        />
      ) : (
        <EmptyRecord
          title={one}
          icon={<FolderIcon aria-hidden />}
          line={
            read.error ??
            drafts.error ??
            (rows.length ? `Click a ${words.one} to see it here.` : `No ${words.many} match that.`)
          }
          loading={!read.data || sorting || Boolean(firstId) || (grid && !draftOf && !drafts.error && rows.length > 0)}
          hideLabel={`Hide the ${one.toLowerCase()}`}
        />
      ),
    },
  })
}
