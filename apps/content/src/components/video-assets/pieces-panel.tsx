import * as React from "react"
import {
  type LucideIcon,
  CopyIcon,
  EyeIcon,
  EyeOffIcon,
  FolderInputIcon,
  ListChecksIcon,
  ListFilterIcon,
  Loader2Icon,
  MoreVerticalIcon,
  PinIcon,
  PinOffIcon,
  SquarePenIcon,
  Trash2Icon,
} from "lucide-react"

import { NoMatches } from "@/components/content-app/no-matches"
import { CrmRowMenu } from "@/components/crm/crm-row"
import { DashboardCardTitleHeader } from "@/components/shared/dashboard-card-header"
import { LoadMoreButton } from "@/components/shared/load-more-button"
import { SelectedMenu, SelectedMenuRow } from "@/components/shared/mass-select"
import { SetDot } from "@/components/video-assets/set-dot"
import { StatusChip } from "@/components/video-assets/status-chip"
import { groupLabel, StatusHeading } from "@/components/video-assets/status-heading"
import { WholeOrHidden } from "@/components/video-editor/editor-panel-header"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { Checkbox } from "@/components/ui/checkbox"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { LoadingRow } from "@/components/ui/loading-row"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { ChoiceRow, SectionLabel } from "@/components/video-assets/filter-menu-rows"
import { getArchiveErrorMessage } from "@/lib/api/archive/items"
import { BIN_LABEL, goesToBin } from "@/lib/content-app/deleting"
import { plural } from "@/lib/format/plural"
import { useSelection } from "@/lib/hooks/use-selection"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"
import {
  VIDEO_SORT_LABELS,
  VIDEO_SORTS,
  VIDEO_STATUS_LABELS,
  type PieceGroup,
  type PieceGroupCounts,
  type VideoSort,
  type VideoStatus,
} from "@/lib/video/project-videos"

/**
 * The first tab on an editor's rail that lists what a project holds: the
 * Videos tab in the video editor and the Carousels tab in the carousel editor
 * (workspace/docs/project-videos.md, carousel-project-carousels.md). Tyler,
 * 1 Nov 2026: "carousels and videos need to have the same pattern".
 *
 * This draws and runs the list: the header's select, filter and + icons, the
 * rows and their menu, paging, and the move and
 * delete windows. Each editor hands in its own data calls and words.
 */

/** What a row needs from a video or a carousel. */
export type PieceItem = {
  id: string
  name: string
  /** Where it stands; the row says it and Filter picks by it (content-status.md). */
  status: VideoStatus
  pinned: boolean
  /** Hidden from this list with Hide, which deletes nothing. Not the Archived status. */
  archived: boolean
}

export type PieceQuery = {
  sort: VideoSort
  /** Always on here: drafts at the top, then exported, posted and archived. */
  draftsFirst: true
  status?: VideoStatus
  archived: boolean
  page: number
}

type BatchResult = { done_ids: string[]; skipped_ids: string[] }

export type PiecesAdapter<T extends PieceItem> = {
  /** "video" and "videos", or "carousel" and "carousels". */
  one: string
  many: string
  /** The tab's title: "Videos" or "Carousels", and its rail icon. */
  title: string
  /** Whose pieces these are, said before "videos" in the heading: "Strolling Toronto videos". Left out, the heading is the title. */
  owner?: string
  icon: React.ReactNode
  /** The open project and the piece open in the editor. */
  projectId: string
  openId: string
  /** The open piece's name as the editor has it, so a rename shows at once. */
  openName: string
  /** False for a guest sent from Project, who may open but not change pieces. */
  canChange: boolean
  /**
   * A count that goes up when the open piece's status changes, such as an export finishing: the list is read
   * again, so its row stops saying Draft at once (Polish/13 Part 1). Absent where nothing needs it.
   */
  readAgain?: number
  list: (query: PieceQuery) => Promise<{
    items: T[]
    total: number
    page: number
    total_pages: number
    /** How many are under each heading, on every page. */
    group_counts?: PieceGroupCounts
  }>
  /** Opens one in the editor; `inProject` when it moved to another project. */
  open: (id: string, inProject?: string) => Promise<void>
  /** Shows one whose status is Archived, which has no files left to edit (archived-videos.md). Absent where there is no such status. */
  openArchived?: (id: string) => Promise<void>
  /** The statuses Filter offers: a carousel is never Archived. */
  statuses: readonly VideoStatus[]
  /** The open piece is gone: open the project on the one it falls back to. */
  reopenProject: () => void
  rename: (id: string, name: string) => Promise<unknown>
  duplicate: (id: string) => Promise<unknown>
  pin: (id: string, pinned: boolean) => Promise<unknown>
  archive: (ids: string[], archived: boolean) => Promise<BatchResult>
  /**
   * Move to project: the person's other projects, the move, and what is said
   * under the move window's title. Left out where pieces stay in their
   * project, as carousels do (Tyler, 27 Nov 2026: "Remove it").
   */
  move?: {
    otherProjects: () => Promise<{ id: string; name: string }[]>
    run: (ids: string[], projectId: string) => Promise<BatchResult>
    note: string
  }
  /**
   * Moves finished ones to the project's Bin for 30 days, the open one's last
   * edit saved first. Left out where there is no Bin, as in No project: there
   * a finished one is deleted for good, and the window asks first.
   */
  moveToBin?: (ids: string[]) => Promise<unknown>
  deleteSummary: (ids: string[]) => Promise<{ count: number; exports: number }>
  remove: (ids: string[]) => Promise<{ deleted_ids: string[]; failed_ids?: string[] }>
  /** The delete window's sentence, once what goes is counted. */
  describeDelete: (summary: { count: number; exports: number }) => string
  errorMessage: (error: unknown) => string
  /** A row's picture and two lines of detail, the first ending in the status chip. */
  row: (item: T) => {
    thumbnail: string | null
    /** Drawn in place of the icon when there is no thumbnail, such as a carousel's first slide. */
    picture?: React.ReactNode
    lines: [string, string]
    status: VideoStatus
    Icon: LucideIcon
    /** A third line, cut short, with its whole words on hover, such as a brief from Promo. */
    note?: { line: string; full: string }
  }
  /** True while a picture is being made, so the list looks again shortly. */
  pending?: (item: T) => boolean
  /** The header's + and what it opens; left out for a guest. */
  newButton?: React.ReactNode
  /** More rows for a piece's menu, under Hide. */
  extraMenu?: (item: T, reload: () => void) => React.ReactNode
}

// How often the list looks again while a picture is being made.
const PICTURE_RECHECK_MS = 5000

type Filters = { sort: VideoSort; status: VideoStatus | "all"; archived: boolean }
const DEFAULT_FILTERS: Filters = { sort: "edited", status: "all", archived: false }

/**
 * What a panel last showed, per project. The editor is drawn afresh for every
 * video or carousel opened, so without this the list would vanish and load
 * again on each switch. A new panel starts from it, at the same scroll, and
 * then reads the list again quietly.
 */
type Remembered = {
  filters: Filters
  items: unknown[]
  total: number
  counts: PieceGroupCounts
  page: number
  pages: number
  scrollTop: number
}
const remembered = new Map<string, Remembered>()

/** The rows under their headings, in the order the list came in: pinned, then a group per status. */
function groupPieces<T extends PieceItem>(items: T[]): [PieceGroup, T[]][] {
  const groups = new Map<PieceGroup, T[]>()
  for (const item of items) {
    const group = item.pinned ? "pinned" : item.status
    const rows = groups.get(group)
    if (rows) rows.push(item)
    else groups.set(group, [item])
  }
  return [...groups]
}

export function PiecesPanel<T extends PieceItem>({ adapter }: { adapter: PiecesAdapter<T> }) {
  const { projectId, openId, one, many, title, canChange } = adapter
  const memoryKey = `${many}:${projectId}`
  const [kept] = React.useState(() => remembered.get(memoryKey))
  const [filters, setFilters] = React.useState<Filters>(kept?.filters ?? DEFAULT_FILTERS)
  const [filterOpen, setFilterOpen] = React.useState(false)
  const [items, setItems] = React.useState<T[] | null>((kept?.items as T[] | undefined) ?? null)
  const [total, setTotal] = React.useState(kept?.total ?? 0)
  const [counts, setCounts] = React.useState<PieceGroupCounts>(kept?.counts ?? {})
  const [page, setPage] = React.useState(kept?.page ?? 1)
  const [pages, setPages] = React.useState(kept?.pages ?? 1)
  const [loadError, setLoadError] = React.useState<string | null>(null)
  const [loadingMore, setLoadingMore] = React.useState(false)
  const [reads, setReads] = React.useState(0)
  const [busyId, setBusyId] = React.useState<string | null>(null)
  const [renamingId, setRenamingId] = React.useState<string | null>(null)
  const [moving, setMoving] = React.useState<string[] | null>(null)
  const [deleting, setDeleting] = React.useState<string[] | null>(null)
  const [selecting, setSelecting] = React.useState(false)
  /** A row's right-click menu, at the pointer. */
  const [rowMenu, setRowMenu] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const selection = useSelection()
  /** Where each ticked one stood when it was ticked, since a filter can take its row off the list. */
  const [tickedStatus, setTickedStatus] = React.useState<ReadonlyMap<string, VideoStatus>>(() => new Map())
  const reload = React.useCallback(() => setReads((count) => count + 1), [])
  // The calls change identity with every render of the editor; the list
  // reads them through a ref so it only reloads when what it asks changes.
  const adapterRef = React.useRef(adapter)
  React.useEffect(() => {
    adapterRef.current = adapter
  })

  const listRef = React.useRef<HTMLDivElement>(null)
  const scrollTop = React.useRef(kept?.scrollTop ?? 0)
  React.useLayoutEffect(() => {
    const viewport = listRef.current?.closest<HTMLElement>('[data-slot="scroll-area-viewport"]')
    if (!viewport) return
    viewport.scrollTop = scrollTop.current
    const onScroll = () => {
      scrollTop.current = viewport.scrollTop
      const entry = remembered.get(memoryKey)
      if (entry) entry.scrollTop = viewport.scrollTop
    }
    viewport.addEventListener("scroll", onScroll, { passive: true })
    return () => viewport.removeEventListener("scroll", onScroll)
  }, [memoryKey])
  React.useEffect(() => {
    if (items === null) return
    remembered.set(memoryKey, {
      filters,
      items,
      total,
      counts,
      page,
      pages,
      scrollTop: scrollTop.current,
    })
  }, [memoryKey, filters, items, total, counts, page, pages])

  const query = React.useMemo(
    () => ({
      sort: filters.sort,
      draftsFirst: true as const,
      status: filters.status === "all" ? undefined : filters.status,
      archived: filters.archived,
    }),
    [filters]
  )

  React.useEffect(() => {
    let active = true
    adapterRef.current
      .list({ ...query, page: 1 })
      .then((loaded) => {
        if (!active) return
        setItems(loaded.items)
        setTotal(loaded.total)
        setCounts(loaded.group_counts ?? {})
        setPage(1)
        setPages(loaded.total_pages)
        setLoadError(null)
      })
      .catch((error) => {
        if (!active) return
        setLoadError(adapterRef.current.errorMessage(error))
      })
    return () => {
      active = false
    }
    // `adapter.readAgain` is not read inside: a change to it only asks for a fresh read (Polish/13 Part 1).
  }, [query, reads, projectId, adapter.readAgain])

  // A picture still being made is asked for again until it arrives.
  const waiting = (adapter.pending && items?.some(adapter.pending)) ?? false
  React.useEffect(() => {
    if (!waiting) return
    const timer = setTimeout(reload, PICTURE_RECHECK_MS)
    return () => clearTimeout(timer)
  }, [reload, waiting, items])

  async function loadMore() {
    setLoadingMore(true)
    try {
      const next = await adapter.list({ ...query, page: page + 1 })
      setItems((current) => [...(current ?? []), ...next.items])
      setCounts(next.group_counts ?? {})
      setPage(next.page)
      setPages(next.total_pages)
    } catch (error) {
      showErrorToast(adapter.errorMessage(error))
    } finally {
      setLoadingMore(false)
    }
  }

  async function open(item: T) {
    if (item.status === "archived" && adapter.openArchived) return adapter.openArchived(item.id)
    if (item.id === openId) return
    await adapter.open(item.id)
  }

  async function run(id: string, action: () => Promise<unknown>) {
    setBusyId(id)
    try {
      await action()
      reload()
    } catch (error) {
      showErrorToast(adapter.errorMessage(error))
    } finally {
      setBusyId(null)
    }
  }

  async function archive(ids: string[], archived: boolean) {
    try {
      await adapter.archive(ids, archived)
      selection.clear()
      reload()
    } catch (error) {
      showErrorToast(adapter.errorMessage(error))
    }
  }

  /** Finished ones go to the Bin without asking (Tyler, 16 Dec 2026: "Bin for 30 days"). */
  async function moveToBin(ids: string[]) {
    if (!adapter.moveToBin) return
    if (ids.length === 1) setBusyId(ids[0])
    try {
      await adapter.moveToBin(ids)
      selection.setSelected((current) => new Set([...current].filter((id) => !ids.includes(id))))
      // With the open one gone, the project opens on the one it falls back to.
      if (ids.includes(openId)) return adapter.reopenProject()
    } catch (error) {
      showErrorToast(getArchiveErrorMessage(error))
    } finally {
      setBusyId(null)
    }
    // After a failure too, since some may have gone before the one that failed.
    reload()
  }

  function toggleSelecting() {
    setSelecting((on) => !on)
    selection.clear()
  }

  const filterCount =
    (filters.sort !== DEFAULT_FILTERS.sort ? 1 : 0) +
    (filters.status !== "all" ? 1 : 0) +
    (filters.archived ? 1 : 0)
  // The order is not a filter: it never hides a row.
  const hidesSome = filters.status !== "all" || filters.archived
  const clearFilters = () => setFilters(DEFAULT_FILTERS)
  const ticked = [...selection.selected]
  const binned = (id: string) => {
    const status = items?.find((item) => item.id === id)?.status ?? tickedStatus.get(id)
    return adapter.moveToBin !== undefined && goesToBin({ kind: one, status })
  }
  const tickedToBin = ticked.filter(binned)
  const tickedForGood = ticked.filter((id) => !binned(id))
  const askToDelete = (id: string) => (binned(id) ? void moveToBin([id]) : setDeleting([id]))

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* The header names the list and its count, then Select, Filter and + at its end, as the editors' other
          panels do (Tyler, 1 Dec 2026: "the first tab is missing title for both carousel and video editior").
          Filter opens a popover to the right, over the stage, and is always drawn, so a filter that finds
          nothing can still be cleared. */}
      <DashboardCardTitleHeader
        // A narrow panel keeps its room for the name: the icon steps aside first, then the count, as Media's do.
        // Neither is ever cut; a long project name is what shortens.
        className="@container/pieces-head @max-[19rem]/pieces-head:[&>:first-child]:hidden [&>h2+div]:shrink-0 @max-[12.5rem]/pieces-head:[&>h2+div:not(:last-child)]:hidden"
        icon={adapter.icon}
        title={
          adapter.owner ? (
            <>
              <span className="flex gap-1 @max-[15.5rem]/pieces-head:hidden">
                <span className="truncate">{adapter.owner}</span>
                <span className="shrink-0">{many}</span>
              </span>
              <span className="hidden @max-[15.5rem]/pieces-head:block">
                <WholeOrHidden>{title}</WholeOrHidden>
              </span>
            </>
          ) : (
            title
          )
        }
        meta={
          items?.length ? (
            <span className="block rounded-full bg-muted px-2 leading-5 font-medium text-foreground tabular-nums">
              {total.toLocaleString()}
            </span>
          ) : null
        }
        action={
          <div
            // At its narrowest the buttons sit closer, so "Carousels" reads whole (Polish/22 Part 30).
            className="flex items-center gap-2 @max-[19rem]/pieces-head:gap-0 @max-[12.5rem]/pieces-head:-mr-2 @max-[12.5rem]/pieces-head:[&_button]:w-7"
          >
            {/* Select sits where Search was, and Search is gone (Tyler, 17 Dec 2026: "remove search function
                and replace that slot with mass select ... and remove the select text in the bottom"). */}
            {canChange && items?.length ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={selecting ? "Done selecting" : `Select ${many}`}
                    aria-pressed={selecting}
                    className={cn(selecting && "bg-accent")}
                    onClick={toggleSelecting}
                  >
                    <ListChecksIcon />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{selecting ? "Done selecting" : `Select ${many}`}</TooltipContent>
              </Tooltip>
            ) : null}
            <Popover open={filterOpen} onOpenChange={setFilterOpen}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <PopoverTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={filterCount ? `Filter ${many}, ${filterCount} set` : `Filter ${many}`}
                      aria-pressed={filterOpen}
                      className="relative"
                    >
                      <ListFilterIcon />
                      {filterCount ? <SetDot /> : null}
                    </Button>
                  </PopoverTrigger>
                </TooltipTrigger>
                <TooltipContent>Filter {many}</TooltipContent>
              </Tooltip>
              {/* Drawn as the Media tab's filter menu: a heading per list,
                  a tick on the one picked, Clear filters under a line. */}
              <PopoverContent side="right" align="start" className="studio-root w-64 gap-0 p-0">
                <SectionLabel>Sort</SectionLabel>
                <div className="grid px-2">
                  {VIDEO_SORTS.map((sort) => (
                    <ChoiceRow
                      key={sort}
                      label={VIDEO_SORT_LABELS[sort]}
                      on={filters.sort === sort}
                      onSelect={() => setFilters({ ...filters, sort })}
                    />
                  ))}
                </div>
                <SectionLabel>Status</SectionLabel>
                <div className="grid px-2">
                  {(["all", ...adapter.statuses] as const).map((status) => (
                    <ChoiceRow
                      key={status}
                      label={status === "all" ? "All statuses" : VIDEO_STATUS_LABELS[status]}
                      on={filters.status === status}
                      onSelect={() => setFilters({ ...filters, status })}
                    />
                  ))}
                </div>
                <SectionLabel>Show</SectionLabel>
                <div className="grid px-2">
                  {([false, true] as const).map((archived) => (
                    <ChoiceRow
                      key={String(archived)}
                      label={archived ? "Hidden" : title}
                      on={filters.archived === archived}
                      onSelect={() => {
                        setFilters({ ...filters, archived })
                        selection.clear()
                      }}
                    />
                  ))}
                </div>
                {filterCount ? (
                  <div className="mt-3 grid border-t p-2">
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="flex h-9 items-center rounded-md px-3 text-left text-sm hover:bg-accent"
                    >
                      Clear filters
                    </button>
                  </div>
                ) : (
                  <div className="h-2" />
                )}
              </PopoverContent>
            </Popover>
            {canChange ? adapter.newButton : null}
          </div>
        }
      />
      <ScrollArea className="min-h-0 flex-1">
        <div ref={listRef} className="grid grid-cols-[minmax(0,1fr)] gap-3 p-3">
          {loadError ? (
            <ErrorRow
              message={loadError}
              onRetry={reload}
            />
          ) : items === null ? null : !items?.length ? (
            <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
              {hidesSome ? (
                <NoMatches words="" noun={many} onClear={clearFilters} />
              ) : (
                `No ${many} in this project yet. Click + to make one.`
              )}
            </p>
          ) : (
            <>
              {ticked.length ? (
                <SelectedMenu
                  count={ticked.length}
                  onClear={selection.clear}
                  main={(menu) => (
                    <>
                      <SelectedMenuRow
                        onClick={() => {
                          menu.close()
                          void archive(ticked, !filters.archived)
                        }}
                      >
                        {filters.archived ? "Show again" : "Hide"}
                      </SelectedMenuRow>
                      {adapter.move ? (
                        <SelectedMenuRow
                          onClick={() => {
                            menu.close()
                            setMoving(ticked)
                          }}
                        >
                          Move to project
                        </SelectedMenuRow>
                      ) : null}
                      {/* Finished and drafts ticked together are two rows, as on a project's Content. */}
                      {tickedToBin.length ? (
                        <SelectedMenuRow
                          onClick={() => {
                            menu.close()
                            void moveToBin(tickedToBin)
                          }}
                          className="text-destructive"
                        >
                          {tickedForGood.length
                            ? `Move ${tickedToBin.length} ${plural(tickedToBin.length, one, many)} to the Bin`
                            : BIN_LABEL}
                        </SelectedMenuRow>
                      ) : null}
                      {tickedForGood.length ? (
                        <SelectedMenuRow
                          onClick={() => {
                            menu.close()
                            setDeleting(tickedForGood)
                          }}
                          className="text-destructive"
                        >
                          {tickedToBin.length
                            ? `Delete ${tickedForGood.length} ${plural(tickedForGood.length, "draft")}`
                            : "Delete"}
                        </SelectedMenuRow>
                      ) : null}
                    </>
                  )}
                  pages={{}}
                />
              ) : null}

              {groupPieces(items).map(([group, rows]) => (
                // Room under each group's last row, which sets the groups apart with no line between them.
                <section key={group} aria-label={groupLabel(group)} className="grid grid-cols-[minmax(0,1fr)] gap-1.5 pb-3">
                  <StatusHeading group={group} count={counts[group] ?? rows.length} />
                  <ul className="grid gap-1">
                    {rows.map((item) => (
                      <PieceRow
                        key={item.id}
                        item={item}
                        one={one}
                        details={adapter.row(item)}
                        name={item.id === openId ? adapter.openName : item.name}
                        current={item.id === openId}
                        canChange={canChange}
                        busy={busyId === item.id}
                        selecting={selecting}
                        ticked={selection.selected.has(item.id)}
                        renaming={renamingId === item.id}
                        extraMenu={adapter.extraMenu?.(item, reload)}
                        deleteLabel={binned(item.id) ? BIN_LABEL : "Delete"}
                        onTick={() => {
                          setTickedStatus((current) => new Map(current).set(item.id, item.status))
                          selection.toggle(item.id)
                        }}
                        onOpen={() => void open(item)}
                        onRename={() => setRenamingId(item.id)}
                        onRenamed={(name) => {
                          setRenamingId(null)
                          if (!name || name === item.name) return
                          void run(item.id, () => adapter.rename(item.id, name))
                        }}
                        onDuplicate={() => void run(item.id, () => adapter.duplicate(item.id))}
                        onPin={() => void run(item.id, () => adapter.pin(item.id, !item.pinned))}
                        onArchive={() => void archive([item.id], !item.archived)}
                        onMove={adapter.move ? () => setMoving([item.id]) : undefined}
                        onDelete={() => askToDelete(item.id)}
                        onRightClick={(x, y) => setRowMenu({ id: item.id, x, y })}
                      />
                    ))}
                  </ul>
                </section>
              ))}
              {page < pages ? (
                <LoadMoreButton
                  loading={loadingMore}
                  className="justify-self-center"
                  onClick={() => void loadMore()}
                />
              ) : null}
            </>
          )}
        </div>
      </ScrollArea>
      {/* Mass select, Duplicate and Delete, as a draft's right-click on a project's Content has (Misc 4, Tyler,
          5 Dec 2026: "Enable right click to delete and mass select", of this list too). The rest stays in the ⋯. */}
      {rowMenu ? (
        <CrmRowMenu
          key={`${rowMenu.id}-${rowMenu.x}-${rowMenu.y}`}
          at={rowMenu}
          massSelect={{ on: selecting, onToggle: toggleSelecting }}
          items={[
            ...(items?.find((item) => item.id === rowMenu.id)?.status === "archived"
              ? []
              : [{ label: "Duplicate", icon: <CopyIcon className="size-4" />, onSelect: () => void run(rowMenu.id, () => adapter.duplicate(rowMenu.id)) }]),
            {
              label: binned(rowMenu.id) ? BIN_LABEL : "Delete",
              icon: <Trash2Icon className="size-4" />,
              destructive: true,
              onSelect: () => askToDelete(rowMenu.id),
            },
          ]}
          onClose={() => setRowMenu(null)}
        />
      ) : null}
      {adapter.move ? (
      <MoveDialog
        adapter={adapter}
        move={adapter.move}
        ids={moving}
        onClose={() => setMoving(null)}
        onMoved={(ids, toProjectId) => {
          setMoving(null)
          selection.clear()
          // The open one went too, so it is opened where it went.
          if (ids.includes(openId)) void adapter.open(openId, toProjectId)
          else reload()
        }}
      />
      ) : null}
      <DeleteDialog
        adapter={adapter}
        ids={deleting}
        onClose={() => setDeleting(null)}
        onDeleted={(ids) => {
          setDeleting(null)
          selection.clear()
          // With the open one gone, the project opens on the one it falls back to.
          if (ids.includes(openId)) adapter.reopenProject()
          else reload()
        }}
      />
    </div>
  )
}

function PieceRow<T extends PieceItem>({
  item,
  one,
  details,
  name,
  current,
  canChange,
  busy,
  selecting,
  ticked,
  renaming,
  extraMenu,
  deleteLabel,
  onTick,
  onOpen,
  onRename,
  onRenamed,
  onDuplicate,
  onPin,
  onArchive,
  onMove,
  onDelete,
  onRightClick,
}: {
  item: T
  one: string
  details: ReturnType<PiecesAdapter<T>["row"]>
  name: string
  current: boolean
  canChange: boolean
  busy: boolean
  selecting: boolean
  ticked: boolean
  renaming: boolean
  extraMenu?: React.ReactNode
  /** "Move to the Bin" for a finished one where there is a Bin, else "Delete". */
  deleteLabel: string
  onTick: () => void
  onOpen: () => void
  onRename: () => void
  onRenamed: (name: string) => void
  onDuplicate: () => void
  onPin: () => void
  onArchive: () => void
  /** Left out where pieces stay in their project. */
  onMove?: () => void
  onDelete: () => void
  /** Opens the row's right-click menu at the pointer. */
  onRightClick: (x: number, y: number) => void
}) {
  const [draft, setDraft] = React.useState(name)
  const { Icon } = details

  return (
    <li
      onContextMenu={(event) => {
        // A guest changes nothing, and a name being typed keeps the browser's own menu for the text.
        if (!canChange || renaming) return
        event.preventDefault()
        onRightClick(event.clientX, event.clientY)
      }}
      className={cn(
        "group/row @container/row relative grid min-w-0 gap-1 rounded-lg p-1.5",
        current ? "bg-accent text-accent-foreground" : "hover:bg-muted"
      )}
    >
      {renaming ? (
        <Input
          autoFocus
          value={draft}
          aria-label={`${one[0].toUpperCase()}${one.slice(1)} name`}
          className="min-w-0"
          onChange={(event) => setDraft(event.target.value)}
          onBlur={() => onRenamed(draft.trim())}
          onKeyDown={(event) => {
            if (event.key === "Enter") onRenamed(draft.trim())
            if (event.key === "Escape") {
              setDraft(name)
              onRenamed("")
            }
          }}
        />
      ) : (
        <>
          {/* The picture on the left and the name beside it, with the
              details under the name (Tyler, 4 Nov 2026: "the title should be
              beside the thumbnail ... and make the thumbnail bigger"). In a
              row narrower than 176px, as in a 1280px window, beside the
              picture left the name one word a line ("New / video"), so there
              the name goes under the picture and has the row's width. */}
          <button
            type="button"
            aria-current={current ? "true" : undefined}
            onClick={onOpen}
            className={cn(
              "flex min-w-0 items-center gap-2 rounded-md text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none @max-[11rem]/row:flex-col @max-[11rem]/row:items-start",
              selecting && "pl-6"
            )}
          >
            <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted">
              {details.thumbnail ? (
                <img src={details.thumbnail} alt="" className="size-full object-cover" />
              ) : (
                (details.picture ?? <Icon className="size-5 text-muted-foreground" />)
              )}
            </span>
            <span className="grid w-full min-w-0 flex-1 gap-0.5">
              <span className="line-clamp-2 min-w-0 pr-6 text-xs font-medium [overflow-wrap:anywhere] @max-[11rem]/row:pr-0">
                {item.pinned ? (
                  <PinIcon className="mr-0.5 inline size-3 text-muted-foreground" aria-label="Pinned" />
                ) : null}
                {name}
              </span>
              <span className="grid min-w-0 text-xs leading-tight text-muted-foreground tabular-nums">
                <span className="flex min-w-0 items-center gap-1.5">
                  <span className="truncate">{details.lines[0]}</span>
                  <StatusChip status={details.status} />
                </span>
                <span className="truncate">{details.lines[1]}</span>
                {details.note ? (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span className="line-clamp-3 break-words">{details.note.line}</span>
                    </TooltipTrigger>
                    <TooltipContent className="max-w-80 whitespace-pre-wrap">{details.note.full}</TooltipContent>
                  </Tooltip>
                ) : null}
              </span>
            </span>
          </button>
          {selecting ? (
            <Checkbox
              checked={ticked}
              onCheckedChange={onTick}
              aria-label={`Select ${name}`}
              className="absolute top-1/2 left-1.5 -translate-y-1/2"
            />
          ) : null}
        </>
      )}
      {!canChange || renaming ? null : (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              disabled={busy}
              aria-label={`More for ${name}`}
              className="absolute top-1 right-1 opacity-0 group-hover/row:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100 [@media(hover:none)]:opacity-100"
            >
              {busy ? <Loader2Icon className="animate-spin" /> : <MoreVerticalIcon />}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuItem
              onSelect={() => {
                setDraft(name)
                onRename()
              }}
            >
              <SquarePenIcon />
              Rename
            </DropdownMenuItem>
            {/* An Archived video's files are gone, or about to go, so a copy of it would play nothing. */}
            {item.status === "archived" ? null : (
              <DropdownMenuItem onSelect={onDuplicate}>
                <CopyIcon />
                Duplicate
              </DropdownMenuItem>
            )}
            {onMove ? (
              <DropdownMenuItem onSelect={onMove}>
                <FolderInputIcon />
                Move to project
              </DropdownMenuItem>
            ) : null}
            {item.archived ? null : (
              <DropdownMenuItem onSelect={onPin}>
                {item.pinned ? <PinOffIcon /> : <PinIcon />}
                {item.pinned ? "Unpin" : "Pin"}
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onSelect={onArchive}>
              {/* Archive and Bring back until 19 Dec 2026, when Archived became a status that deletes files. */}
              {item.archived ? <EyeIcon /> : <EyeOffIcon />}
              {item.archived ? "Show again" : "Hide"}
            </DropdownMenuItem>
            {extraMenu}
            <DropdownMenuItem variant="destructive" onSelect={onDelete}>
              <Trash2Icon />
              {deleteLabel}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </li>
  )
}

/** Picks another of the person's projects and moves the pieces into it. */
function MoveDialog<T extends PieceItem>({
  adapter,
  move: moveWith,
  ids,
  onClose,
  onMoved,
}: {
  adapter: PiecesAdapter<T>
  move: NonNullable<PiecesAdapter<T>["move"]>
  ids: string[] | null
  onClose: () => void
  onMoved: (ids: string[], toProjectId: string) => void
}) {
  const open = ids !== null
  const [projects, setProjects] = React.useState<{ id: string; name: string }[] | null>(null)
  const [target, setTarget] = React.useState("")
  const [busy, setBusy] = React.useState(false)
  const { failure, fail, tries, retry } = useFailedRead(ids)
  const adapterRef = React.useRef({ adapter, moveWith })
  React.useEffect(() => {
    adapterRef.current = { adapter, moveWith }
  })

  React.useEffect(() => {
    if (!ids) return
    let active = true
    adapterRef.current.moveWith
      .otherProjects()
      .then((loaded) => {
        if (active) setProjects(loaded)
      })
      .catch((error) => {
        if (active) fail(ids, adapterRef.current.adapter.errorMessage(error))
      })
    return () => {
      active = false
    }
  }, [ids, tries, fail])

  async function move() {
    if (!ids) return
    if (!target) {
      showErrorToast("Pick the project to move to.")
      return
    }
    setBusy(true)
    try {
      const result = await moveWith.run(ids, target)
      setTarget("")
      onMoved(result.done_ids, target)
    } catch (error) {
      showErrorToast(adapter.errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const count = ids?.length ?? 0
  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogContent variant="admin" className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            Move {count === 1 ? adapter.one : `${count} ${adapter.many}`} to a project
          </DialogTitle>
          <DialogDescription>{moveWith.note}</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <div className="grid gap-2">
            <Label htmlFor="move-piece-project">Project</Label>
            {failure ? (
              <ErrorRow message={failure} onRetry={retry} className="py-2" />
            ) : projects === null ? (
              <LoadingRow label="Loading your projects" />
            ) : projects.length ? (
              <Select value={target} onValueChange={setTarget}>
                <SelectTrigger id="move-piece-project">
                  <SelectValue placeholder="Pick a project" />
                </SelectTrigger>
                <SelectContent>
                  {projects.map((project) => (
                    <SelectItem key={project.id} value={project.id}>
                      {project.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <p className="text-sm text-muted-foreground">
                You have no other project to move to. Make one from the projects list first.
              </p>
            )}
          </div>
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" size="lg" onClick={onClose}>
            Cancel
          </Button>
          <Button type="button" size="lg" disabled={busy} onClick={() => void move()}>
            {busy ? <Loader2Icon className="animate-spin" /> : null}
            Move
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Why the read behind a window failed, for the rows it is open on only, and Try again, which reads once more. */
function useFailedRead(ids: string[] | null) {
  const [failed, setFailed] = React.useState<{ ids: string[]; message: string } | null>(null)
  const [tries, setTries] = React.useState(0)
  const fail = React.useCallback((forIds: string[], message: string) => setFailed({ ids: forIds, message }), [])
  const retry = React.useCallback(() => {
    dismissErrorToast()
    setFailed(null)
    setTries((count) => count + 1)
  }, [])
  return { failure: failed !== null && failed.ids === ids ? failed.message : null, fail, tries, retry }
}

/** Says what goes with the pieces, then deletes them. */
function DeleteDialog<T extends PieceItem>({
  adapter,
  ids,
  onClose,
  onDeleted,
}: {
  adapter: PiecesAdapter<T>
  ids: string[] | null
  onClose: () => void
  onDeleted: (ids: string[]) => void
}) {
  const open = ids !== null
  // The count belongs to the ids it was read for, so a window opened for
  // others never shows the last window's count.
  const askedFor = ids?.join(",") ?? ""
  const [counted, setCounted] = React.useState<{
    for: string
    count: number
    exports: number
  } | null>(null)
  const summary = counted?.for === askedFor ? counted : null
  const [busy, setBusy] = React.useState(false)
  const { failure, fail, tries, retry } = useFailedRead(ids)
  const adapterRef = React.useRef(adapter)
  React.useEffect(() => {
    adapterRef.current = adapter
  })

  React.useEffect(() => {
    if (!ids) return
    let active = true
    adapterRef.current
      .deleteSummary(ids)
      .then((loaded) => {
        if (active) setCounted({ for: ids.join(","), ...loaded })
      })
      .catch((error) => {
        if (active) fail(ids, adapterRef.current.errorMessage(error))
      })
    return () => {
      active = false
    }
  }, [ids, tries, fail])

  async function remove() {
    if (!ids) return
    setBusy(true)
    try {
      const result = await adapter.remove(ids)
      const failed = result.failed_ids?.length ?? 0
      if (failed) {
        showErrorToast(
          `${failed} ${plural(failed, adapter.one, adapter.many)} could not be deleted, because a file would not come out of storage. Try again.`
        )
      }
      onDeleted(result.deleted_ids)
    } catch (error) {
      showErrorToast(adapter.errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const count = ids?.length ?? 0
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => (next ? undefined : onClose())}
      title={count === 1 ? `Delete this ${adapter.one}?` : `Delete ${count} ${adapter.many}?`}
      description={
        failure
          ? `${count === 1 ? "It is" : "They are"} deleted for good. What goes with ${count === 1 ? "it" : "them"} could not be counted.`
          : summary
            ? adapter.describeDelete(summary)
            : "Counting what goes with them."
      }
      confirmLabel={`Delete ${count === 1 ? adapter.one : adapter.many}`}
      loading={busy}
      onConfirm={() => void remove()}
    >
      {failure ? <ErrorRow message={failure} onRetry={retry} className="py-2" /> : null}
    </ConfirmDialog>
  )
}
