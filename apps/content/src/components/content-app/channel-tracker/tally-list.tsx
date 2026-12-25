import * as React from "react"
import { isString, keptKey, useKept, useKeptOwner } from "@/lib/content-app/kept-in-browser"
import { useNavigate } from "@tanstack/react-router"
import {
  ColumnsIcon,
  FolderOpenIcon,
  Loader2Icon,
  PlusIcon,
  Trash2Icon,
  TvMinimalPlayIcon,
  DollarSignIcon,
  FilmIcon,
  HistoryIcon,
  StarIcon,
} from "lucide-react"

import { PinButton } from "@/components/content-app/pin-button"
import { pinMenuItem, PinnedMark } from "@/components/content-app/pinned-mark"
import { TallyNotesCard } from "@/components/content-app/channel-tracker/tally-notes"
import { pinnedFirst } from "@/lib/content-app/pinned-first"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { CrmRowMenu, type RowMenuItem } from "@/components/crm/crm-row"
import { CrmTable, CrmTableRow, MainCell } from "@/components/crm/crm-table"
import { EmptyRecord, FooterState, RecordFrame } from "@/components/crm/record-frame"
import { EnterOnDoubleClick, rowMark } from "@/components/content-app/enter-on-double-click"
import { ListHeader } from "@/components/content-app/list-header"
import { SettingsWords } from "@/components/content-app/settings-words"
import { ColumnsMenu } from "@/components/content-app/channel-tracker/columns-menu"
import { ChannelAvatar, dollarsText, effortPill, ProjectSelect, RatingBadge, sideLine, SideMoney, totalDollars } from "@/components/content-app/channel-tracker/tally-parts"
import { NewVideos } from "@/components/content-app/channel-tracker/new-videos"
import { ProjectHeading } from "@/components/content-app/channel-tracker/project-heading"
import { ProjectReadsMenu, ReadsNote, useProjectReads, type ProjectReads } from "@/components/content-app/channel-tracker/project-reads"
import { TrackerListHeading, TrackerProjects } from "@/components/content-app/channel-tracker/tracker-projects"
import { useTallyRating } from "@/components/content-app/channel-tracker/use-tally-rating"
import { TIGHT_COLUMN } from "@/components/content-app/tight-column"
import { DetailNote, DetailRow, DetailRows } from "@/components/dashboard-page/detail-rows"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { SelectedMenu, SelectedMenuRow } from "@/components/shared/mass-select"
import { NewRecordDropdown } from "@/components/shared/new-record-dropdown"
import { PanelCard } from "@/components/shared/panel-card"
import { PanelReopenButton } from "@/components/shared/three-panels"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { ErrorRow } from "@/components/ui/error-row"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { LoadingRow } from "@/components/ui/loading-row"
import { TableCell } from "@/components/ui/table"
import {
  getTrackerErrorMessage,
  loadTallies,
  pinSavedTally,
  removeTallies,
  saveTallyNotes,
  tallyChannel,
  type TallyListRow,
} from "@/lib/api/content-app/channel-tracker"
import type { ProjectRow } from "@/lib/api/social/projects"
import { CHANNEL_INPUT_ERROR, readChannelInput } from "@/lib/content-app/channel-tracker/channel-input"
import { tallyProject, ytProjectTally } from "@/lib/content-app/channel-tracker/project-sums"
import { channelEfforts, EFFORT_CHECKS, EFFORT_CHECK_LABELS, type ChannelEffort } from "@/lib/content-app/channel-tracker/effort"
import { channelRatings, EFFORT_EASE, VIDEO_KINDS, VIDEO_KIND_LABELS, type ChannelRating, type TallyRatingMode } from "@/lib/content-app/channel-tracker/tally"
import { COMPARE_MAX, NO_PROJECT, type ToolSearch } from "@/lib/content-app/channel-tracker/tools-search"
import { useHiddenColumns } from "@/lib/content-app/hidden-columns"
import { narrowerThan, useBoxWidth } from "@/lib/content-app/use-box-width"
import { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import { useRememberedChoice } from "@/lib/remembered-choice"
import { postedDateText } from "@/lib/social/wording"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useClearSelectionOnListChange } from "@/lib/hooks/use-clear-selection"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { useLoad } from "@/lib/hooks/use-load"
import { useSelection } from "@/lib/hooks/use-selection"
import { useListSearchNavigate, useOpenRecord } from "@/lib/nav/list-search"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"
import { formatCount } from "@/lib/viral/creators"

type Column = "channel" | "rating" | "effort" | "long" | "shorts" | "longViews" | "shortsViews" | "average" | "money" | "ran"

/**
 * The columns the ⋮ can hide; the channel's name always shows. Each is as wide as its figures (`TIGHT_COLUMN`)
 * and keeps the width it drops out at as the middle narrows, picked so that every column showing fits beside a
 * name of 12 letters or more with the bin still inside the panel: at 1280 the list was 100px wider than its
 * panel, with Last run cut and the bin out of view (polish batch 7, 30 Nov 2026).
 */
type TallyColumn = Exclude<Column, "channel">
const TALLY_COLUMNS: ReadonlyArray<{ key: TallyColumn; label: string; className: string }> = [
  // Views a video against the other channels, 1 to 10 (Tyler, 29 Nov 2026: "Add a new col for the channels table called "Rating"").
  { key: "rating", label: "Rating", className: "hidden md:hidden @lg:table-cell" },
  // How much work a channel puts into its long videos, 0 to 10 (Tyler, 7 Dec 2026: "Add a new parameter rating for
  // "Effort""), beside the Rating it feeds.
  { key: "effort", label: "Effort", className: "hidden md:hidden @xl:table-cell" },
  { key: "long", label: "Long videos", className: "hidden md:hidden @2xl:table-cell" },
  { key: "shorts", label: "Shorts", className: "hidden md:hidden @2xl:table-cell" },
  // The views columns only on a wide middle, so the channel's name keeps its room.
  { key: "longViews", label: "Long views", className: "hidden md:hidden @6xl:table-cell" },
  { key: "shortsViews", label: "Shorts views", className: "hidden md:hidden @6xl:table-cell" },
  // Every view over every video, all sides: the number the Rating measures (Tyler, 29 Nov 2026: "add a col for
  // average view per video").
  // From a 1,024px middle, not 896: at 1440 it took the room "Maximiniano Nascimento" needed (polish batch 11).
  { key: "average", label: "Avg views", className: "hidden md:hidden @5xl:table-cell" },
  { key: "money", label: "Earned", className: "hidden md:hidden @3xl:table-cell" },
  { key: "ran", label: "Last run", className: "hidden md:hidden @lg:table-cell" },
]
/** Under this width no column shows, so a row says its Rating and Earned under its name (`@lg`, 32rem). */
const COLUMNS_FROM_PX = 512
const TALLY_COLUMN_KEYS: readonly TallyColumn[] = TALLY_COLUMNS.map((column) => column.key)
const ALL_COLUMNS: readonly Column[] = ["channel", ...TALLY_COLUMN_KEYS]
/** A name starts A to Z; every number starts biggest first. */
const sortStartsOn = (column: Column) => (column === "channel" ? "asc" : "desc")

/** The saved list's read, kept between visits so coming back draws it at once. */
const LIST_READ = "content-channel-tallies"

/** How often the list asks again while a channel on it is being read. */
const READING_CHECK_MS = 10_000

/**
 * YT Channel Tracker's saved tallies (Part 3; Tyler, 28 Nov 2026: "results
 * can be saved"). It opens on the Projects table (`TrackerProjects`; Tyler,
 * 2 Dec 2026: "a project table instead of all the channels"), and a project
 * opened there (`?project=<id>`, or `none`) lists its channels: a row per
 * channel with its long videos, Shorts, their views and its money. One click
 * shows a row on the right and a double click opens it
 * (`one-click-two-clicks.md`).
 *
 * - **Tally a channel** is the one primary button: a dropdown with the link
 *   box and the project it is filed under.
 * - **Select** in the ⋮ ticks channels; the ticked ones can be compared side
 *   by side, two to four (Part 24), or deleted.
 */
export function TallyList({
  search,
  projects,
  frame,
}: {
  search: ToolSearch
  projects: ProjectRow[]
  frame: CrmFrame
}) {
  const navigate = useNavigate()
  const read = useLoad(loadTallies, getTrackerErrorMessage, { remember: LIST_READ })
  const setTallies = read.setData
  // A channel reading: the list and the Projects table follow it as it lands, as the Instagram list does.
  const reading = Boolean(read.data?.some((row) => row.reading))
  React.useEffect(() => {
    if (!reading) return
    let gone = false
    const timer = window.setInterval(() => {
      void loadTallies()
        .then((next) => (gone ? undefined : setTallies(next)))
        .catch(() => {})
    }, READING_CHECK_MS)
    return () => {
      gone = true
      window.clearInterval(timer)
    }
  }, [reading, setTallies])
  const goToTally = (id: string) => void navigate({ to: "/admin/projects", search: { tool: search.tool, tally: id } })
  const newTally = <NewTally projects={projects} projectHere={search.project} onMade={goToTally} />
  const heading = search.project ? <ProjectHeading search={search} /> : <TrackerListHeading tool="yt-channel" />
  const projectTallies = React.useMemo(() => read.data?.map(ytProjectTally) ?? [], [read.data])
  const inProject = search.project
  if (!read.data) {
    return frame({
      ids: [],
      middle: (
        <>
          <ListHeader tabs={heading} search={null} massSelect={null} menuLabel="More for tallies" />
          {read.error ? <ErrorRow message={read.error} onRetry={read.retry} className="p-4" /> : <LoadingRow label="Reading your tallies" />}
        </>
      ),
      right: { label: "Tally", showLabel: "Show the tally", content: <EmptyRecord title="Tally" icon={null} line="" loading hideLabel="Hide the tally" /> },
    })
  }
  if (!inProject) return <TrackerProjects tool="yt-channel" tallies={projectTallies} projects={projects} search={search} frame={frame} newTally={newTally} />
  return (
    <OpenProject
      key={inProject}
      tallies={read.data}
      setTallies={read.setData}
      reload={read.retry}
      search={search}
      project={inProject}
      frame={frame}
      goToTally={goToTally}
      newTally={newTally}
    />
  )
}

/** One project's page: its Channels tab or its New videos tab, and the reading of all its channels, which both show. */
function OpenProject({ reload, ...page }: Omit<React.ComponentProps<typeof SavedTallies>, "reads"> & { /** Reads the saved tallies again. */ reload: () => void }) {
  const { search, project, frame, newTally } = page
  const projectId = project === NO_PROJECT ? null : project
  const [version, setVersion] = React.useState(0)
  const reads = useProjectReads(search.tool, projectId, () => {
    reload()
    setVersion((count) => count + 1)
  })
  if (search.feed === "new") return <NewVideos search={search} projectId={projectId} frame={frame} reads={reads} version={version} newTally={newTally} />
  return <SavedTallies {...page} reads={reads} />
}

/** One project's channels, at `?project=<id>` or `none`. */
function SavedTallies({
  tallies,
  setTallies,
  search,
  project,
  frame,
  goToTally,
  newTally,
  reads,
}: {
  tallies: TallyListRow[]
  setTallies: React.Dispatch<React.SetStateAction<TallyListRow[] | null>>
  search: ToolSearch
  /** The project open: its id, or `NO_PROJECT`. */
  project: string
  frame: CrmFrame
  goToTally: (id: string) => void
  newTally: React.ReactNode
  /** Reading every channel here for new videos (`project-reads.tsx`). */
  reads: ProjectReads
}) {
  const navigate = useNavigate()
  const setListSearch = useListSearchNavigate()
  const setOpen = useOpenRecord()
  const q = search.q ?? ""
  // The heading sort holds as it was left (Tyler, 29 Nov 2026: "the sorting does not save").
  const { sort, direction, toggleSort } = useRememberedTableSort<Column>("content-tally-list", ALL_COLUMNS, { sort: "ran", direction: "desc" }, sortStartsOn)
  const [massSelect, setMassSelect] = React.useState(false)
  const selection = useSelection()
  const [deleting, setDeleting] = React.useState<TallyListRow[] | null>(null)
  const closingDeleting = useLastValue(deleting)
  const shownDeleting = deleting ?? closingDeleting
  const [rightClick, setRightClick] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const [run, busy] = useAsyncAction(getTrackerErrorMessage)

  const [hiddenColumns, toggleColumn] = useHiddenColumns<TallyColumn>("content-tally-list-hidden-columns", TALLY_COLUMN_KEYS)
  const [listBox, listWidth] = useBoxWidth()
  const onPhone = narrowerThan(listWidth, COLUMNS_FROM_PX)
  const shownColumns = TALLY_COLUMNS.filter((column) => !hiddenColumns.has(column.key))
  // Rated against every channel on the list, whatever the search or project shows, so a rating never moves with a filter.
  const ratingMode = useTallyRating()
  const efforts = React.useMemo(() => channelEfforts(tallies).efforts, [tallies])
  const ratings = React.useMemo(() => channelRatings(tallies, { mode: ratingMode, efforts }), [tallies, ratingMode, efforts])
  /**
   * The line under a channel's name. On a phone, where no column shows, its Rating and what it earned, so the
   * list is more than names (polish batch 9, 30 Nov 2026); wider, its @handle. The sample says so here, where
   * its badge beside the name left the name one letter.
   */
  const lineOf = (row: TallyListRow) => {
    if (onPhone) return `Rating ${ratings.get(row.id)?.rating ?? "-"} · Effort ${efforts.get(row.id)?.effort ?? "-"} · Earned ${dollarsText(totalDollars(row.dollars))}`
    if (row.isSample) return "Sample"
    return row.handle ? `@${row.handle}` : (row.projectName ?? undefined)
  }
  const rows = React.useMemo(() => {
    const needle = q.trim().toLowerCase()
    const sign = direction === "asc" ? 1 : -1
    const value = (row: TallyListRow): number | string => {
      if (sort === "channel") return row.title.toLowerCase()
      if (sort === "rating") return ratings.get(row.id)?.score ?? -1
      if (sort === "effort") return efforts.get(row.id)?.effort ?? -1
      if (sort === "long") return row.totals.long.videos
      if (sort === "shorts") return row.totals.short.videos
      if (sort === "longViews") return row.totals.long.views
      if (sort === "shortsViews") return row.totals.short.views
      if (sort === "average") return ratings.get(row.id)?.viewsPerVideo ?? -1
      if (sort === "money") return totalDollars(row.dollars) ?? -1
      return row.lastRunAt ? Date.parse(row.lastRunAt) : 0
    }
    const sorted = tallies
      .filter((row) => tallyProject(row).id === project)
      .filter((row) => !needle || `${row.title} ${row.handle ?? ""}`.toLowerCase().includes(needle))
      .sort((a, b) => {
        const left = value(a)
        const right = value(b)
        const order = typeof left === "string" ? left.localeCompare(String(right)) : left - Number(right)
        return order * sign || a.title.localeCompare(b.title)
      })
    return pinnedFirst(sorted, (row) => row.pinned)
  }, [ratings, efforts, direction, project, q, sort, tallies])
  const ids = rows.map((row) => row.id)
  const openRow = tallies.find((row) => row.id === search.open) ?? null

  // The right panel is never empty: the first row opens while none of the list's is.
  const firstId = rows[0]?.id
  const openInList = Boolean(search.open && ids.includes(search.open))
  React.useEffect(() => {
    if (firstId && !openInList) setListSearch({ open: firstId })
  }, [firstId, openInList, setListSearch])
  const [pressedId, setPressedId] = React.useState<string>()
  const pick = (id: string) => {
    setPressedId(id)
    setOpen(id)
  }

  useClearSelectionOnListChange(selection.setSelected, `${q}|${project}`)
  const selected = rows.filter((row) => selection.selected.has(row.id))
  const toggleMassSelect = (tickId?: string) => {
    if (massSelect) {
      selection.clear()
      setMassSelect(false)
      return
    }
    setMassSelect(true)
    if (tickId) selection.setSelected(new Set([tickId]))
  }

  const compare = (list: TallyListRow[]) => {
    if (list.length < 2 || list.length > COMPARE_MAX) {
      showErrorToast(`Tick 2 to ${COMPARE_MAX} tallies to compare them side by side.`)
      return
    }
    void navigate({ to: "/admin/projects", search: { tool: search.tool, compare: list.map((row) => row.id).join(",") } })
  }

  async function remove(list: TallyListRow[]) {
    const gone = new Set(list.map((row) => row.id))
    const ok = await run(async () => {
      await removeTallies([...gone])
      setTallies((current) => (current ? current.filter((row) => !gone.has(row.id)) : current))
      selection.clear()
    })
    if (ok) setDeleting(null)
  }

  /** The row moves at once, and goes back if the save is refused. */
  function pin(row: TallyListRow) {
    const show = (pinned: boolean) => setTallies((current) => current?.map((each) => (each.id === row.id ? { ...each, pinned } : each)) ?? current)
    show(!row.pinned)
    void run(async () => {
      try {
        await pinSavedTally(row.id, !row.pinned)
      } catch (error) {
        show(row.pinned)
        throw error
      }
    })
  }

  const actionsFor = (row: TallyListRow): RowMenuItem[] => [
    { label: "Open tally", icon: <FolderOpenIcon className="size-4" />, onSelect: () => goToTally(row.id) },
    pinMenuItem(row.pinned, () => pin(row)),
    { label: "Delete", icon: <Trash2Icon className="size-4" />, destructive: true, onSelect: () => setDeleting([row]) },
  ]

  const middle = (
    <>
      <ListHeader
        tabs={<ProjectHeading search={search} />}
        end={<PanelReopenButton side="right" label="Show the tally" />}
        selected={
          massSelect && selected.length ? (
            <SelectedMenu
              count={selected.length}
              busy={busy}
              onClear={selection.clear}
              pages={{}}
              main={(menu) => (
                <>
                  <SelectedMenuRow
                    onClick={() => {
                      menu.close()
                      compare(selected)
                    }}
                  >
                    <ColumnsIcon className="size-4" />
                    Compare side by side
                  </SelectedMenuRow>
                  <SelectedMenuRow
                    className="text-destructive"
                    onClick={() => {
                      menu.close()
                      setDeleting(selected)
                    }}
                  >
                    <Trash2Icon className="size-4" />
                    Delete
                  </SelectedMenuRow>
                </>
              )}
            />
          ) : null
        }
        menuLabel="More for tallies"
        search={{
          name: "tally-search",
          label: "Search tallies by channel name",
          placeholder: "Search channels",
          value: q,
          onChange: (text) => setListSearch({ q: text.trim() ? text : undefined }),
        }}
        // Select is in the project's own ⋮, with the reading of its channels.
        massSelect={null}
        primary={
          <>
            {newTally}
            <ProjectReadsMenu reads={reads} massSelect={{ on: massSelect, onToggle: () => toggleMassSelect() }} />
          </>
        }
      />
      <ReadsNote reads={reads} />
      {/* The box whose width says whether any column shows; it takes no room of its own. */}
      <div ref={listBox} aria-hidden className="h-0 w-full shrink-0" />
      <EnterOnDoubleClick onEnter={goToTally}>
        <CrmTable<Column>
          columns={[
            { key: "channel", label: "Channel", column: "main", className: "min-w-40" },
            ...shownColumns.map(({ key, label, className }) => ({ key, label, column: "meta" as const, className: cn(TIGHT_COLUMN, className) })),
            // The ⋮ over the bins: a tick per column to hide or show it (Tyler, 29 Nov 2026: "Add a 3 dot dropdown
            // here that I can hide/unhide a col"). The table's own actions column has no heading of its own to hold
            // it, so this list draws its last column, the bins included.
            {
              key: "columns",
              sortable: false,
              column: "meta",
              className: cn(TIGHT_COLUMN, "w-px text-right"),
              label: <ColumnsMenu columns={TALLY_COLUMNS} hidden={hiddenColumns} onToggle={toggleColumn} />,
            },
          ]}
          sort={sort}
          direction={direction}
          onSort={toggleSort}
          actions={false}
          select={
            massSelect
              ? { noun: "tallies", disabled: ids.length === 0, checked: selection.selectAllState(ids), onToggle: () => selection.toggleVisible(ids) }
              : null
          }
          empty={
            rows.length > 0
              ? null
              : q
                ? "No tallies match that."
                : "No channels in this project yet. Paste a channel into Tally a channel to count its long videos and Shorts."
          }
        >
          {rows.map((row) => (
            <CrmTableRow
              key={row.id}
              open={row.id === search.open}
              label={row.title}
              tick={{ shown: massSelect, ticked: selection.selected.has(row.id), onToggle: () => selection.toggle(row.id) }}
              onOpen={() => pick(row.id)}
              cog={false}
              onRightClick={(x, y) => setRightClick({ id: row.id, x, y })}
            >
              {/* The channel's own picture before its name (Tyler, 29 Nov 2026: "Add channel avatar"), an icon when it has none. */}
              <MainCell
                lead={<ChannelAvatar url={row.avatarUrl} className="size-8 shrink-0" />}
                name={row.title}
                line={lineOf(row)}
              >
                {row.pinned ? <PinnedMark /> : null}
                <span hidden {...rowMark(row.id)} />
              </MainCell>
              {shownColumns.map(({ key, className }) => (
                <TableCell key={key} column="mutedMeta" className={cn(TIGHT_COLUMN, "tabular-nums", className)}>
                  {key === "rating" ? (
                    <RatingBadge rating={ratings.get(row.id)} />
                  ) : key === "effort" ? (
                    <RatingBadge rating={effortPill(efforts.get(row.id))} />
                  ) : key === "long" ? (
                    row.totals.long.videos.toLocaleString("en-US")
                  ) : key === "shorts" ? (
                    row.totals.short.videos.toLocaleString("en-US")
                  ) : key === "longViews" ? (
                    formatCount(row.totals.long.views)
                  ) : key === "shortsViews" ? (
                    formatCount(row.totals.short.views)
                  ) : key === "average" ? (
                    // As the Rating: none for the sample's made-up numbers.
                    averageText(ratings.get(row.id)?.viewsPerVideo ?? null)
                  ) : key === "money" ? (
                    dollarsText(totalDollars(row.dollars))
                  ) : row.reading ? (
                    "Reading now"
                  ) : row.lastRunAt ? (
                    postedDateText(new Date(row.lastRunAt))
                  ) : (
                    "Not read yet"
                  )}
                </TableCell>
              ))}
              {/* The bin, drawn as the table draws its own (`CrmTableRow`), under the ⋮. */}
              <TableCell column="actions" className={cn(TIGHT_COLUMN, "text-right")}>
                <PinButton name={row.title} pinned={row.pinned} onPin={() => pin(row)} />
                <Button type="button" variant="ghost" size="icon-sm" aria-label={`Delete ${row.title}`} className="hover:text-destructive" onClick={() => setDeleting([row])}>
                  <Trash2Icon className="size-4" />
                </Button>
              </TableCell>
            </CrmTableRow>
          ))}
        </CrmTable>
      </EnterOnDoubleClick>
      {rightClick ? (
        <CrmRowMenu
          key={`${rightClick.id}-${rightClick.x}-${rightClick.y}`}
          at={rightClick}
          massSelect={{ on: massSelect, onToggle: () => toggleMassSelect(!massSelect ? rightClick.id : undefined) }}
          items={(() => {
            const row = tallies.find((each) => each.id === rightClick.id)
            return row ? actionsFor(row) : []
          })()}
          onClose={() => setRightClick(null)}
        />
      ) : null}
    </>
  )

  return frame({
    ids,
    showMiddleFor: `${q}|${project}`,
    showRightFor: pressedId && pressedId === search.open ? pressedId : undefined,
    middle,
    right: {
      label: "Tally",
      showLabel: "Show the tally",
      content: openRow ? (
        <TallySummary key={openRow.id} row={openRow} rating={ratings.get(openRow.id)} effort={efforts.get(openRow.id)} mode={ratingMode} onOpen={() => goToTally(openRow.id)} />
      ) : (
        <EmptyRecord
          title="Tally"
          icon={<TvMinimalPlayIcon aria-hidden />}
          line={rows.length ? "Click a tally to see it here." : "Tally a channel to see it here."}
          loading={Boolean(firstId)}
          hideLabel="Hide the tally"
        />
      ),
    },
    windows: (
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) setDeleting(null)
        }}
        title={shownDeleting && shownDeleting.length === 1 ? `Delete ${shownDeleting[0].title}?` : `Delete ${shownDeleting?.length ?? 0} tallies?`}
        description="Every run of it goes too. The channel on YouTube is not touched, and it can be tallied again any time."
        confirmLabel="Delete"
        destructive
        loading={busy}
        onConfirm={() => {
          if (deleting) void remove(deleting)
        }}
      />
    ),
  })
}

/** "84.6k", or "-" for the sample and a channel with nothing read. */
function averageText(average: number | null): string {
  return average === null ? "-" : formatCount(Math.round(average))
}

/** How the Rating was worked out, under it on the right, in the words of the setting it follows. */
function ratingNote(rating: ChannelRating, mode: TallyRatingMode) {
  if (mode === "views" || rating.effort === null) return "Rated by Avg views, every view over every video, against the channel on the list with the most, which is a 10: half as many is a 5."
  const guessed = rating.effortGuessed ? ` Its Effort is not read yet, so the list's middle Effort, ${rating.effort}, stands in.` : ""
  return `Rated by views a video for the effort put in: Avg views divided by Effort plus ${EFFORT_EASE}, against the channel on the list with the most, which is a 10. Big views on little effort rate highest.${guessed}`
}

/** "Effort counted on 180 of 540 long videos". */
function countedLine(effort: ChannelEffort) {
  return `Effort counted on ${effort.known.toLocaleString("en-US")} of ${effort.long.toLocaleString("en-US")} long ${effort.long === 1 ? "video" : "videos"}.`
}

/** One saved tally on the right: its notes, each side's videos and views, the Rating and its Effort, the money, and Open tally at its foot. */
function TallySummary({
  row,
  rating,
  effort,
  mode,
  onOpen,
}: {
  row: TallyListRow
  rating: ChannelRating | undefined
  effort: ChannelEffort | undefined
  mode: TallyRatingMode
  onOpen: () => void
}) {
  const total = totalDollars(row.dollars)
  return (
    <RecordFrame
      avatar={<ChannelAvatar url={row.avatarUrl} className="size-6" />}
      title={row.title}
      line={row.isSample ? "Sample" : row.handle ? `@${row.handle}` : null}
      hideLabel="Hide the tally"
      body={
        <div className="grid grid-cols-[minmax(0,1fr)]">
          {row.notes === null ? null : <TallyNotesCard id={row.id} notes={row.notes} save={saveTallyNotes} />}
          <PanelCard icon={<FilmIcon />} storageId="channel-tally-summary-sides" title="Videos">
            <DetailRows>
              {VIDEO_KINDS.map((kind) => (
                <DetailRow key={kind} label={VIDEO_KIND_LABELS[kind]} value={sideLine(row.totals, kind)} />
              ))}
              <DetailRow label="Subscribers" value={formatCount(row.subscribers)} />
            </DetailRows>
          </PanelCard>
          {/* How the Rating came out: views a video, the Effort it was divided by, and the Rating (Tyler, 7 Dec 2026,
              picking "Rating breakdown on the right"). */}
          <PanelCard icon={<StarIcon />} storageId="channel-tally-summary-rating" title="Rating" meta={rating ? String(rating.rating) : "-"}>
            <DetailRows>
              <DetailRow label="Avg views" value={averageText(rating?.viewsPerVideo ?? null)} />
              <DetailRow label="Effort" value={<RatingBadge rating={effortPill(effort)} />} />
              {effort ? EFFORT_CHECKS.map((check) => <DetailRow key={check} label={EFFORT_CHECK_LABELS[check]} value={String(effort.checks[check])} />) : null}
            </DetailRows>
            {rating ? (
              <DetailNote>
                {/* One press from the setting it follows (Polish/10 Part 10). */}
                {ratingNote(rating, mode)} <SettingsWords words="Switch what it measures in Settings → YouTube, under YT Channel Tracker." />
              </DetailNote>
            ) : null}
            {row.isSample ? null : effort ? (
              <DetailNote>{countedLine(effort)} Each check is ranked against the channels on the list: the most on the list is a 10.</DetailNote>
            ) : row.effort.long === 0 ? (
              <DetailNote>Effort counts long videos alone, and this channel has none.</DetailNote>
            ) : (
              <DetailNote>
                Effort is not read yet. It counts the subtitles, timestamps and length of the long videos, read a few at a time in the background.
              </DetailNote>
            )}
          </PanelCard>
          <PanelCard icon={<DollarSignIcon />} storageId="channel-tally-summary-money" title="Earned" meta={total === null ? undefined : dollarsText(total)}>
            {total === null ? (
              <DetailNote>Open the tally and type a CPM in its ⋮, under Money, to see what the channel made.</DetailNote>
            ) : (
              <DetailRows>
                {VIDEO_KINDS.map((kind) => (
                  <DetailRow
                    key={kind}
                    label={VIDEO_KIND_LABELS[kind]}
                    value={<SideMoney videos={row.totals[kind].videos} dollars={row.dollars[kind]} monetized={row.monetized[kind]} />}
                  />
                ))}
              </DetailRows>
            )}
          </PanelCard>
          <PanelCard icon={<HistoryIcon />} storageId="channel-tally-summary-runs" title="Runs" meta={row.runs}>
            <DetailRows>
              <DetailRow label="Last run" value={row.reading ? "Reading now" : row.lastRunAt ? postedDateText(new Date(row.lastRunAt)) : "Not read yet"} />
              <DetailRow label="Project" value={row.projectName ?? "None"} />
            </DetailRows>
          </PanelCard>
        </div>
      }
      footer={
        <>
          <FooterState>
            <span className="text-muted-foreground">{row.isSample ? "Made-up numbers" : "Runs again every week"}</span>
          </FooterState>
          <Button type="button" onClick={onOpen}>
            <FolderOpenIcon />
            Open tally
          </Button>
        </>
      }
    />
  )
}

/** No project, as kept in storage. */
const NO_PICK = "none"

/**
 * Tally a channel: the link box and the project, as every New dropdown is
 * drawn. Pressed, it reads the whole channel from YouTube, which takes a few
 * seconds for most channels and up to a minute for the biggest, and the
 * tally opens.
 */
function NewTally({
  projects,
  projectHere,
  onMade,
}: {
  projects: ProjectRow[]
  /** The project whose channels are showing, or `NO_PROJECT`; none on the Projects table. */
  projectHere: string | undefined
  onMade: (id: string) => void
}) {
  const [open, setOpen] = React.useState(false)
  // A pasted link waits until it is added (coming-back.md).
  const [text, setText] = useKept(keptKey("tracker-link", useKeptOwner()), "", isString)
  // The project last picked here is kept in this browser and the window opens on it (Tyler, 29 Nov 2026: "should
  // remember my last selected project"). A project deleted since reads as No project.
  const projectIds = React.useMemo(() => [NO_PICK, ...projects.map((project) => project.id)], [projects])
  const [lastProject, setLastProject] = useRememberedChoice<string>("content-tally-new-project", NO_PICK, projectIds)
  // Inside a project the window opens on that project until another is picked; on the Projects table, on the last one picked.
  const [picked, setPicked] = React.useState(false)
  const here = projectHere === NO_PROJECT ? null : projects.some((project) => project.id === projectHere) ? (projectHere ?? null) : undefined
  const projectId = !picked && here !== undefined ? here : lastProject === NO_PICK ? null : lastProject
  const setProjectId = (next: string | null) => {
    setPicked(true)
    setLastProject(next ?? NO_PICK)
  }
  const [invalid, setInvalid] = React.useState(false)
  const [run, busy] = useAsyncAction(getTrackerErrorMessage)

  async function submit() {
    if (!readChannelInput(text)) {
      setInvalid(true)
      showErrorToast(CHANNEL_INPUT_ERROR)
      return
    }
    setInvalid(false)
    await run(async () => {
      const { id } = await tallyChannel(text.trim(), projectId)
      setOpen(false)
      setText("")
      onMade(id)
    })
  }

  return (
    <NewRecordDropdown
      label="Tally a channel"
      open={open}
      onOpenChange={(next) => {
        // A read under way finishes with the window open, so its tally opens where it was asked for.
        if (busy) return
        if (next) setPicked(false)
        setOpen(next)
      }}
      submitLabel={busy ? "Reading the channel…" : "Tally it"}
      busy={busy}
      onSubmit={() => void submit()}
      trigger={
        <DashboardToolbarButton type="button" aria-label="Tally a channel">
          <PlusIcon className="size-4" />
          <span className="@max-3xl:sr-only">Tally a channel</span>
        </DashboardToolbarButton>
      }
    >
      <div className="grid gap-2">
        <Label htmlFor="tally-link">Channel</Label>
        <Input
          id="tally-link"
          autoFocus
          value={text}
          maxLength={300}
          placeholder="youtube.com/@channel or @handle"
          aria-invalid={invalid || undefined}
          disabled={busy}
          onChange={(event) => setText(event.target.value)}
          onBlur={() => setInvalid(Boolean(text.trim()) && !readChannelInput(text))}
        />
      </div>
      <ProjectSelect id="tally-project" value={projectId} projects={projects} onChange={setProjectId} disabled={busy} />
      {busy ? (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2Icon className="size-3.5 animate-spin" aria-hidden />
          Reading every video. Most channels take a few seconds, the biggest up to a minute.
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">A video link works too. A channel already saved runs again in place.</p>
      )}
    </NewRecordDropdown>
  )
}
