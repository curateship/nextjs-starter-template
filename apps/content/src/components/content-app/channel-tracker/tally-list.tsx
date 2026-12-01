import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import { ColumnsIcon, FolderOpenIcon, Loader2Icon, PlusIcon, Trash2Icon, TvMinimalPlayIcon } from "lucide-react"

import type { CrmFrame } from "@/components/crm/crm-frame"
import { CrmRowMenu, type RowMenuItem } from "@/components/crm/crm-row"
import { CrmTable, CrmTableRow, MainCell } from "@/components/crm/crm-table"
import { EmptyRecord, FooterState, RecordFrame } from "@/components/crm/record-frame"
import { EnterOnDoubleClick, rowMark } from "@/components/content-app/enter-on-double-click"
import { HeaderChoice, ListHeader } from "@/components/content-app/list-header"
import { ColumnsMenu } from "@/components/content-app/channel-tracker/columns-menu"
import { ChannelAvatar, dollarsText, ProjectSelect, sideLine, SideMoney, totalDollars } from "@/components/content-app/channel-tracker/tally-parts"
import { TIGHT_COLUMN } from "@/components/content-app/tight-column"
import { DetailNote, DetailRow, DetailRows } from "@/components/dashboard-page/detail-rows"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { SelectedMenu, SelectedMenuRow } from "@/components/shared/mass-select"
import { NewRecordDropdown } from "@/components/shared/new-record-dropdown"
import { PanelCard } from "@/components/shared/panel-card"
import { MiddleHeading, PanelReopenButton } from "@/components/shared/three-panels"
import { ViewMenu } from "@/components/shared/view-menu"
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
  removeTallies,
  tallyChannel,
  type TallyListRow,
} from "@/lib/api/content-app/channel-tracker"
import type { ProjectRow } from "@/lib/api/social/projects"
import { CHANNEL_INPUT_ERROR, channelLink, readChannelInput } from "@/lib/content-app/channel-tracker/channel-input"
import { channelRatings, VIDEO_KINDS, VIDEO_KIND_LABELS, type ChannelRating } from "@/lib/content-app/channel-tracker/tally"
import { COMPARE_MAX, NO_PROJECT, TOOL_LABELS, type ToolSearch } from "@/lib/content-app/channel-tracker/tools-search"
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

type Column = "channel" | "rating" | "long" | "shorts" | "longViews" | "shortsViews" | "average" | "money" | "ran"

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
  { key: "long", label: "Long videos", className: "hidden md:hidden @2xl:table-cell" },
  { key: "shorts", label: "Shorts", className: "hidden md:hidden @2xl:table-cell" },
  // The views columns only on a wide middle, so the channel's name keeps its room.
  { key: "longViews", label: "Long views", className: "hidden md:hidden @6xl:table-cell" },
  { key: "shortsViews", label: "Shorts views", className: "hidden md:hidden @6xl:table-cell" },
  // Every view over every video, all sides: the number the Rating measures (Tyler, 29 Nov 2026: "add a col for
  // average view per video").
  { key: "average", label: "Avg views", className: "hidden md:hidden @4xl:table-cell" },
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

/**
 * YT Channel Tracker's saved tallies (Part 3; Tyler, 28 Nov 2026: "results
 * can be saved"): a row per channel with its long videos, Shorts, their views
 * and its money. One click shows the tally on the right and a double click
 * opens it (`one-click-two-clicks.md`).
 *
 * - **Tally a channel** is the one primary button: a dropdown with the link
 *   box and the project it is filed under.
 * - **The project dropdown** narrows the list to one project's tallies, or to
 *   the ones filed under none.
 * - **Select** in the ⋮ ticks rows; the ticked ones can be compared side by
 *   side, two to four (Part 24), or deleted.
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
  const read = useLoad(loadTallies, getTrackerErrorMessage, { remember: LIST_READ })
  if (!read.data) {
    return frame({
      ids: [],
      middle: (
        <>
          <ListHeader tabs={<MiddleHeading icon={TvMinimalPlayIcon} label={TOOL_LABELS[search.tool]} />} search={null} massSelect={null} menuLabel="More for tallies" />
          {read.error ? <ErrorRow message={read.error} onRetry={read.retry} className="p-4" /> : <LoadingRow label="Reading your tallies" />}
        </>
      ),
      right: { label: "Tally", showLabel: "Show the tally", content: <EmptyRecord title="Tally" icon={null} line="" loading hideLabel="Hide the tally" /> },
    })
  }
  return <SavedTallies tallies={read.data} setTallies={read.setData} search={search} projects={projects} frame={frame} />
}

function SavedTallies({
  tallies,
  setTallies,
  search,
  projects,
  frame,
}: {
  tallies: TallyListRow[]
  setTallies: React.Dispatch<React.SetStateAction<TallyListRow[] | null>>
  search: ToolSearch
  projects: ProjectRow[]
  frame: CrmFrame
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
  const projectFilter = search.project
  // Rated against every channel on the list, whatever the search or project shows, so a rating never moves with a filter.
  const ratings = React.useMemo(() => channelRatings(tallies), [tallies])
  /**
   * The line under a channel's name. On a phone, where no column shows, its Rating and what it earned, so the
   * list is more than names (polish batch 9, 30 Nov 2026); wider, its @handle. The sample says so here, where
   * its badge beside the name left the name one letter.
   */
  const lineOf = (row: TallyListRow) => {
    if (onPhone) return `Rating ${ratings.get(row.id)?.rating ?? "-"} · Earned ${dollarsText(totalDollars(row.dollars))}`
    if (row.isSample) return "Sample"
    return row.handle ? `@${row.handle}` : (row.projectName ?? undefined)
  }
  const rows = React.useMemo(() => {
    const needle = q.trim().toLowerCase()
    const sign = direction === "asc" ? 1 : -1
    const value = (row: TallyListRow): number | string => {
      if (sort === "channel") return row.title.toLowerCase()
      if (sort === "rating") return ratings.get(row.id)?.viewsPerVideo ?? -1
      if (sort === "long") return row.totals.long.videos
      if (sort === "shorts") return row.totals.short.videos
      if (sort === "longViews") return row.totals.long.views
      if (sort === "shortsViews") return row.totals.short.views
      if (sort === "average") return ratings.get(row.id)?.viewsPerVideo ?? -1
      if (sort === "money") return totalDollars(row.dollars) ?? -1
      return row.lastRunAt ? Date.parse(row.lastRunAt) : 0
    }
    return tallies
      .filter((row) => !projectFilter || (projectFilter === NO_PROJECT ? !row.projectName : row.projectId === projectFilter))
      .filter((row) => !needle || `${row.title} ${row.handle ?? ""}`.toLowerCase().includes(needle))
      .sort((a, b) => {
        const left = value(a)
        const right = value(b)
        const order = typeof left === "string" ? left.localeCompare(String(right)) : left - Number(right)
        return order * sign || a.title.localeCompare(b.title)
      })
  }, [ratings, direction, projectFilter, q, sort, tallies])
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

  useClearSelectionOnListChange(selection.setSelected, `${q}|${projectFilter ?? ""}`)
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

  const goToTally = (id: string) => void navigate({ to: "/admin/projects", search: { tool: search.tool, tally: id } })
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

  const actionsFor = (row: TallyListRow): RowMenuItem[] => [
    { label: "Open tally", icon: <FolderOpenIcon className="size-4" />, onSelect: () => goToTally(row.id) },
    { label: "Delete", icon: <Trash2Icon className="size-4" />, destructive: true, onSelect: () => setDeleting([row]) },
  ]

  // The list's own dropdown: every project's tallies, the ones filed under none, or one project's.
  const counts = new Map<string, number>()
  for (const row of tallies) {
    const key = row.projectName && row.projectId ? row.projectId : NO_PROJECT
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  const projectChoices = [
    { value: "", label: "All projects", count: tallies.length },
    { value: NO_PROJECT, label: "No project", count: counts.get(NO_PROJECT) ?? 0 },
    ...projects.filter((project) => counts.has(project.id)).map((project) => ({ value: project.id, label: project.name, count: counts.get(project.id) ?? 0 })),
  ]

  const middle = (
    <>
      <ListHeader
        tabs={<MiddleHeading icon={TvMinimalPlayIcon} label={TOOL_LABELS[search.tool]} />}
        choices={
          <HeaderChoice>
            <ViewMenu
              label="Which project"
              value={projectFilter ?? ""}
              choices={projectChoices}
              onValueChange={(next) => setListSearch({ project: next || undefined, open: undefined })}
            />
          </HeaderChoice>
        }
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
        massSelect={{ on: massSelect, onToggle: () => toggleMassSelect() }}
        primary={<NewTally search={search} projects={projects} onMade={goToTally} />}
      />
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
              : q || projectFilter
                ? "No tallies match that."
                : "No tallies yet. Paste a channel into Tally a channel to count its long videos and Shorts."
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
              <MainCell lead={<ChannelAvatar url={row.avatarUrl} className="size-8 shrink-0" />} name={row.title} line={lineOf(row)}>
                <span hidden {...rowMark(row.id)} />
              </MainCell>
              {shownColumns.map(({ key, className }) => (
                <TableCell key={key} column="mutedMeta" className={cn(TIGHT_COLUMN, "tabular-nums", className)}>
                  {key === "rating" ? (
                    <RatingBadge rating={ratings.get(row.id)} />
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
    showMiddleFor: `${q}|${projectFilter ?? ""}`,
    showRightFor: pressedId && pressedId === search.open ? pressedId : undefined,
    middle,
    right: {
      label: "Tally",
      showLabel: "Show the tally",
      content: openRow ? (
        <TallySummary key={openRow.id} row={openRow} rating={ratings.get(openRow.id)} onOpen={() => goToTally(openRow.id)} />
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

/**
 * The Rating as its number on a grey pill (Tyler, 29 Nov 2026: "Dont put 10 of 10. Put "10" with a bg"), or "-" for
 * the sample and a channel with nothing read.
 */
function RatingBadge({ rating }: { rating: ChannelRating | undefined }) {
  if (!rating) return <span>-</span>
  return (
    <span className="inline-flex min-w-7 justify-center rounded-md bg-muted px-1.5 py-0.5 text-xs font-medium text-foreground tabular-nums">
      {rating.rating}
    </span>
  )
}

/** One saved tally on the right: each side's videos and views, the money, and Open tally at its foot. */
function TallySummary({ row, rating, onOpen }: { row: TallyListRow; rating: ChannelRating | undefined; onOpen: () => void }) {
  const total = totalDollars(row.dollars)
  return (
    <RecordFrame
      avatar={<ChannelAvatar url={row.avatarUrl} className="size-6" />}
      title={row.title}
      line={row.isSample ? "Sample" : row.handle ? `@${row.handle}` : null}
      hideLabel="Hide the tally"
      body={
        <div className="grid grid-cols-[minmax(0,1fr)]">
          <PanelCard storageId="channel-tally-summary-sides" title="Videos">
            <DetailRows>
              {VIDEO_KINDS.map((kind) => (
                <DetailRow key={kind} label={VIDEO_KIND_LABELS[kind]} value={sideLine(row.totals, kind)} />
              ))}
              <DetailRow label="Subscribers" value={formatCount(row.subscribers)} />
              <DetailRow label="Rating" value={<RatingBadge rating={rating} />} />
              {rating ? <DetailRow label="Avg views" value={averageText(rating.viewsPerVideo)} /> : null}
            </DetailRows>
            {rating ? <DetailNote>Rated by Avg views, every view over every video, against the channel on the list with the most, which is a 10: half as many is a 5.</DetailNote> : null}
          </PanelCard>
          <PanelCard storageId="channel-tally-summary-money" title="Earned" meta={total === null ? undefined : dollarsText(total)}>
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
          <PanelCard storageId="channel-tally-summary-runs" title="Runs" meta={row.runs}>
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
 * tally opens. "Tally this channel" from Research opens it filled in
 * (`fill`, `for`; Part 26).
 */
function NewTally({
  search,
  projects,
  onMade,
}: {
  search: ToolSearch
  projects: ProjectRow[]
  onMade: (id: string) => void
}) {
  const setListSearch = useListSearchNavigate()
  const [open, setOpen] = React.useState(Boolean(search.fill))
  const [text, setText] = React.useState(search.fill ? channelLink(search.fill) : "")
  // The project last picked here is kept in this browser and the window opens on it (Tyler, 29 Nov 2026: "should
  // remember my last selected project"); Research's "Tally this channel" opens on its own project without changing
  // the kept one. A project deleted since reads as No project.
  const projectIds = React.useMemo(() => [NO_PICK, ...projects.map((project) => project.id)], [projects])
  const [lastProject, setLastProject] = useRememberedChoice<string>("content-tally-new-project", NO_PICK, projectIds)
  const [fromResearch, setFromResearch] = React.useState<string | null>(search.for ?? null)
  const projectId = fromResearch ?? (lastProject === NO_PICK ? null : lastProject)
  const setProjectId = (next: string | null) => {
    setFromResearch(null)
    setLastProject(next ?? NO_PICK)
  }
  const [invalid, setInvalid] = React.useState(false)
  const [run, busy] = useAsyncAction(getTrackerErrorMessage)

  // Filled once from Research's link, then the address forgets it, so a reload does not open it again.
  const filled = Boolean(search.fill || search.for)
  React.useEffect(() => {
    if (filled) setListSearch({ fill: undefined, for: undefined })
  }, [filled, setListSearch])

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
        if (!busy) setOpen(next)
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
