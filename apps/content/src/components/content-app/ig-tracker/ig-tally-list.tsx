import * as React from "react"
import { isString, keptKey, useKept, useKeptOwner } from "@/lib/content-app/kept-in-browser"
import { useNavigate } from "@tanstack/react-router"
import {
  ColumnsIcon,
  FolderOpenIcon,
  UserRoundSearchIcon,
  Loader2Icon,
  PlusIcon,
  Trash2Icon,
  HistoryIcon,
  ImageIcon,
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
import { ColumnsMenu } from "@/components/content-app/channel-tracker/columns-menu"
import { ChannelAvatar, ProjectSelect, RatingBadge } from "@/components/content-app/channel-tracker/tally-parts"
import { ProjectHeading } from "@/components/content-app/channel-tracker/project-heading"
import { ProjectReadsMenu, ReadsNote, useProjectReads, type ProjectReads } from "@/components/content-app/channel-tracker/project-reads"
import { TrackerListHeading, TrackerProjects } from "@/components/content-app/channel-tracker/tracker-projects"
import { NewPosts } from "@/components/content-app/ig-tracker/new-posts"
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
import { Label } from "@/components/ui/label"
import { LoadingRow } from "@/components/ui/loading-row"
import { TableCell } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { getIgTrackerErrorMessage, loadIgTallies, pinSavedIgTally, removeIgTallies, saveIgTallyNotes, tallyIgAccounts } from "@/lib/api/content-app/ig-tracker"
import type { ProjectRow } from "@/lib/api/social/projects"
import { igProjectTally, tallyProject } from "@/lib/content-app/channel-tracker/project-sums"
import { COMPARE_MAX, networkOfTool, NO_PROJECT, type AccountTool, type ToolSearch } from "@/lib/content-app/channel-tracker/tools-search"
import {
  ACCOUNTS_AT_ONCE,
  averagePlays,
  daysAgoText,
  engagementPer100,
  followerGrowthText,
  igRatings,
  kindsOf,
  readAccounts,
  signedCount,
  TRACKER_WORDS,
  type IgRating,
  type IgTallyListRow,
  type TrackerNetwork,
} from "@/lib/content-app/ig-tracker/ig-tally"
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

type Column = "account" | "rating" | "followers" | "reel" | "carousel" | "photo" | "engagement" | "average" | "growth" | "posted" | "ran"
type TallyColumn = Exclude<Column, "account">

/**
 * The columns the ⋮ can hide; the account's name always shows. Each is as wide as its figures and comes in at the
 * width where every column showing fits beside a name of 160px with the bin still inside the panel, measured on
 * 1 Dec 2026: Rating 84px and Last run 96 from a 512px middle, Followers 106 from 576, Engagement 126 from 768,
 * Reels 78 from 896, Last posted 120 from 1,024, Followers this week 173 from 1,152, Avg views 107 from 1,280, and
 * Carousels 109 and Photos 89 from 1,344. Each waits a step longer than it needs, so the account's name reads
 * whole: at 1440 "Sample: Desk Stretch Daily" was cut by 80px (polish batch 11). At 1440 with both side panels
 * open the middle is 908px, so it shows up to Reels; at 1280, 793px, up to Engagement.
 */
const TALLY_COLUMNS: ReadonlyArray<{ key: TallyColumn; label: string; className: string }> = [
  // Engagement against the other accounts, 1 to 10 (Tyler, 1 Dec 2026: "Engagement rate").
  { key: "rating", label: "Rating", className: "hidden md:hidden @lg:table-cell" },
  { key: "followers", label: "Followers", className: "hidden md:hidden @xl:table-cell" },
  { key: "engagement", label: "Engagement", className: "hidden md:hidden @3xl:table-cell" },
  { key: "reel", label: "Reels", className: "hidden md:hidden @4xl:table-cell" },
  // Days since the newest post (Part 18).
  { key: "posted", label: "Last posted", className: "hidden md:hidden @5xl:table-cell" },
  // Followers gained since about a week ago (Part 20).
  { key: "growth", label: "Followers this week", className: "hidden md:hidden @6xl:table-cell" },
  { key: "average", label: "Avg views", className: "hidden md:hidden @[80rem]:table-cell" },
  { key: "carousel", label: "Carousels", className: "hidden md:hidden @[84rem]:table-cell" },
  { key: "photo", label: "Photos", className: "hidden md:hidden @[84rem]:table-cell" },
  { key: "ran", label: "Last run", className: "hidden md:hidden @lg:table-cell" },
]
/** Under this width no column shows, so a row says its Rating and followers under its name (`@lg`, 32rem). */
const COLUMNS_FROM_PX = 512
const TALLY_COLUMN_KEYS: readonly TallyColumn[] = TALLY_COLUMNS.map((column) => column.key)
const ALL_COLUMNS: readonly Column[] = ["account", ...TALLY_COLUMN_KEYS]
const sortStartsOn = (column: Column) => (column === "account" ? "asc" : "desc")

/** Each network's saved list's read, kept between visits so coming back draws it at once. */
const LIST_READ: Record<TrackerNetwork, string> = { instagram: "content-ig-tallies", tiktok: "content-tiktok-tallies" }
const LIST_LOAD: Record<TrackerNetwork, () => Promise<IgTallyListRow[]>> = { instagram: () => loadIgTallies("instagram"), tiktok: () => loadIgTallies("tiktok") }

/** The columns a network's list has: TikTok's posts are videos alone, with no Carousels or Photos. */
function columnsOf(network: TrackerNetwork) {
  if (network === "instagram") return TALLY_COLUMNS
  return TALLY_COLUMNS.filter((column) => column.key !== "carousel" && column.key !== "photo").map((column) =>
    column.key === "reel" ? { ...column, label: TRACKER_WORDS.tiktok.kinds.reel } : column
  )
}

/** While a row reads or waits its turn, the list asks again this often. */
const READING_CHECK_MS = 10_000

/**
 * IG Account Tracker's saved tallies (`workspace/docs/ig-account-tracker.md`).
 * It opens on the Projects table (`TrackerProjects`, as YT Channel Tracker's;
 * Tyler, 2 Dec 2026: "do the same feature for IG account tracker"), and a
 * project opened there (`?project=<id>`, or `none`) lists its accounts: a row
 * per account with its followers, Rating, engagement and posts. One click
 * shows a row on the right and a double click opens it
 * (`one-click-two-clicks.md`).
 *
 * - **Tally an account** is the one primary button: a dropdown with the
 *   accounts box, one or several (Part 15), and the project.
 * - **Select** in the ⋮ ticks accounts; the ticked ones can be compared side
 *   by side, two to four, or deleted.
 */
export function IgTallyList({ search, projects, frame }: { search: ToolSearch; projects: ProjectRow[]; frame: CrmFrame }) {
  const navigate = useNavigate()
  const tool = search.tool as AccountTool
  const network = networkOfTool(tool)
  const read = useLoad(LIST_LOAD[network], getIgTrackerErrorMessage, { remember: LIST_READ[network] })
  const setTallies = read.setData
  // Accounts reading, or pasted together and waiting their turn: the list and the Projects table follow them as they land.
  const waiting = Boolean(read.data?.some((row) => !row.isSample && (row.reading || !row.lastRunAt)))
  React.useEffect(() => {
    if (!waiting) return
    const timer = window.setInterval(() => {
      void loadIgTallies(network)
        .then((next) => setTallies(next))
        .catch(() => {})
    }, READING_CHECK_MS)
    return () => window.clearInterval(timer)
  }, [waiting, setTallies, network])
  const projectTallies = React.useMemo(() => read.data?.map(igProjectTally) ?? [], [read.data])

  const goToTally = (id: string) => void navigate({ to: "/admin/projects", search: { tool, tally: id } })
  const newTally = (
    <NewIgTally
      network={network}
      projects={projects}
      projectHere={search.project}
      onMade={goToTally}
      onAdded={() =>
        void loadIgTallies(network)
          .then((next) => setTallies(next))
          .catch((error: unknown) => showErrorToast(getIgTrackerErrorMessage(error)))
      }
    />
  )
  if (!read.data) {
    return frame({
      ids: [],
      middle: (
        <>
          <ListHeader tabs={search.project ? <ProjectHeading search={search} /> : <TrackerListHeading tool={tool} />} search={null} massSelect={null} menuLabel="More for tallies" />
          {read.error ? <ErrorRow message={read.error} onRetry={read.retry} className="p-4" /> : <LoadingRow label="Reading your tallies" />}
        </>
      ),
      right: { label: "Tally", showLabel: "Show the tally", content: <EmptyRecord title="Tally" icon={null} line="" loading hideLabel="Hide the tally" /> },
    })
  }
  if (!search.project) return <TrackerProjects tool={tool} tallies={projectTallies} projects={projects} search={search} frame={frame} newTally={newTally} />
  return (
    <OpenProject
      key={`${tool}:${search.project}`}
      tallies={read.data}
      setTallies={setTallies}
      reload={read.retry}
      search={search}
      project={search.project}
      projects={projects}
      frame={frame}
      goToTally={goToTally}
      newTally={newTally}
    />
  )
}

/** One project's page: its Accounts tab or its New posts tab, and the reading of all its accounts, which both show. */
function OpenProject({
  reload,
  projects,
  ...page
}: Omit<React.ComponentProps<typeof SavedIgTallies>, "reads"> & { projects: ProjectRow[]; /** Reads the saved tallies again. */ reload: () => void }) {
  const { search, project, frame, newTally } = page
  const projectId = project === NO_PROJECT ? null : project
  const [version, setVersion] = React.useState(0)
  const readAgain = () => {
    reload()
    setVersion((count) => count + 1)
  }
  const reads = useProjectReads(search.tool, projectId, readAgain)
  if (search.feed === "new")
    return <NewPosts search={search} projectId={projectId} projects={projects} frame={frame} reads={reads} version={version} newTally={newTally} onFiled={readAgain} />
  return <SavedIgTallies {...page} reads={reads} />
}

/** "Reading now", "Waiting to be read", or when it last ran. */
function lastRunText(row: Pick<IgTallyListRow, "reading" | "lastRunAt">) {
  if (row.reading) return "Reading now"
  return row.lastRunAt ? postedDateText(new Date(row.lastRunAt)) : "Waiting to be read"
}

function daysSince(iso: string | null): number | null {
  return iso ? Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 86_400_000)) : null
}

/** One project's accounts, at `?project=<id>` or `none`. */
function SavedIgTallies({
  tallies,
  setTallies,
  search,
  project,
  frame,
  goToTally,
  newTally,
  reads,
}: {
  tallies: IgTallyListRow[]
  setTallies: React.Dispatch<React.SetStateAction<IgTallyListRow[] | null>>
  search: ToolSearch
  /** The project open: its id, or `NO_PROJECT`. */
  project: string
  frame: CrmFrame
  goToTally: (id: string) => void
  newTally: React.ReactNode
  /** Reading every account here for new posts (`project-reads.tsx`). */
  reads: ProjectReads
}) {
  const navigate = useNavigate()
  const setListSearch = useListSearchNavigate()
  const setOpen = useOpenRecord()
  const tool = search.tool as AccountTool
  const network = networkOfTool(tool)
  const words = TRACKER_WORDS[network]
  const q = search.q ?? ""
  // The heading sort holds as it was left, as YT Channel Tracker's does.
  const { sort, direction, toggleSort } = useRememberedTableSort<Column>("content-ig-tally-list", ALL_COLUMNS, { sort: "ran", direction: "desc" }, sortStartsOn)
  const [massSelect, setMassSelect] = React.useState(false)
  const selection = useSelection()
  const [deleting, setDeleting] = React.useState<IgTallyListRow[] | null>(null)
  const closingDeleting = useLastValue(deleting)
  const shownDeleting = deleting ?? closingDeleting
  const [rightClick, setRightClick] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const [run, busy] = useAsyncAction(getIgTrackerErrorMessage)

  const [hiddenColumns, toggleColumn] = useHiddenColumns<TallyColumn>("content-ig-tally-list-hidden-columns", TALLY_COLUMN_KEYS)
  const [listBox, listWidth] = useBoxWidth()
  const onPhone = narrowerThan(listWidth, COLUMNS_FROM_PX)
  const shownColumns = columnsOf(network).filter((column) => !hiddenColumns.has(column.key))
  // Rated against every account on the list, whatever the search or project shows.
  const ratings = React.useMemo(() => igRatings(tallies), [tallies])
  const lineOf = (row: IgTallyListRow) => {
    if (onPhone) {
      // The sample, or an account with no Rating yet, says what it is rather than "Rating -" (polish batch 10).
      const rating = ratings.get(row.id)?.rating
      const lead = row.isSample ? "Sample" : rating === undefined ? null : `Rating ${rating}`
      // TikTok's followers are known only once a phone has read them.
      return [lead, network === "tiktok" && row.followers === null ? null : `${formatCount(row.followers)} followers`].filter(Boolean).join(" · ")
    }
    if (row.isSample) return "Sample"
    return `@${row.handle}`
  }
  const rows = React.useMemo(() => {
    const needle = q.trim().toLowerCase()
    const sign = direction === "asc" ? 1 : -1
    const value = (row: IgTallyListRow): number | string => {
      if (sort === "account") return row.name.toLowerCase()
      if (sort === "rating" || sort === "engagement") return ratings.get(row.id)?.engagement ?? -1
      if (sort === "followers") return row.followers ?? -1
      if (sort === "reel" || sort === "carousel" || sort === "photo") return row.totals[sort].posts
      if (sort === "average") return averagePlays(row.totals) ?? -1
      if (sort === "growth") return row.followersWeek ?? Number.NEGATIVE_INFINITY
      if (sort === "posted") return row.lastPostAt ? Date.parse(row.lastPostAt) : 0
      return row.lastRunAt ? Date.parse(row.lastRunAt) : 0
    }
    const sorted = tallies
      .filter((row) => tallyProject(row).id === project)
      .filter((row) => !needle || `${row.name} ${row.handle}`.toLowerCase().includes(needle))
      .sort((a, b) => {
        const left = value(a)
        const right = value(b)
        const order = typeof left === "string" ? left.localeCompare(String(right)) : left - Number(right)
        return order * sign || a.name.localeCompare(b.name)
      })
    return pinnedFirst(sorted, (row) => row.pinned)
  }, [ratings, direction, project, q, sort, tallies])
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

  const compare = (list: IgTallyListRow[]) => {
    if (list.length < 2 || list.length > COMPARE_MAX) {
      showErrorToast(`Tick 2 to ${COMPARE_MAX} tallies to compare them side by side.`)
      return
    }
    void navigate({ to: "/admin/projects", search: { tool, compare: list.map((row) => row.id).join(",") } })
  }

  async function remove(list: IgTallyListRow[]) {
    const gone = new Set(list.map((row) => row.id))
    const ok = await run(async () => {
      await removeIgTallies([...gone])
      setTallies((current) => (current ? current.filter((row) => !gone.has(row.id)) : current))
      selection.clear()
    })
    if (ok) setDeleting(null)
  }

  /** The row moves at once, and goes back if the save is refused. */
  function pin(row: IgTallyListRow) {
    const show = (pinned: boolean) => setTallies((current) => current?.map((each) => (each.id === row.id ? { ...each, pinned } : each)) ?? current)
    show(!row.pinned)
    void run(async () => {
      try {
        await pinSavedIgTally(row.id, !row.pinned)
      } catch (error) {
        show(row.pinned)
        throw error
      }
    })
  }

  const actionsFor = (row: IgTallyListRow): RowMenuItem[] => [
    { label: "Open tally", icon: <FolderOpenIcon className="size-4" />, onSelect: () => goToTally(row.id) },
    pinMenuItem(row.pinned, () => pin(row)),
    { label: "Delete", icon: <Trash2Icon className="size-4" />, destructive: true, onSelect: () => setDeleting([row]) },
  ]

  const cellOf = (row: IgTallyListRow, key: TallyColumn): React.ReactNode => {
    if (key === "rating") return <RatingBadge rating={ratings.get(row.id)} />
    if (key === "followers") return formatCount(row.followers)
    if (key === "engagement") return engagementPer100(row.isSample ? null : row.engagement)
    if (key === "reel" || key === "carousel" || key === "photo") return row.totals[key].posts.toLocaleString("en-US")
    if (key === "average") {
      const average = averagePlays(row.totals)
      return row.isSample || average === null ? "-" : formatCount(Math.round(average))
    }
    if (key === "growth") return row.followersWeek === null ? "-" : signedCount(row.followersWeek)
    if (key === "posted") return daysAgoText(daysSince(row.lastPostAt))
    return lastRunText(row)
  }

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
          name: "ig-tally-search",
          label: "Search tallies by account name",
          placeholder: "Search accounts",
          value: q,
          onChange: (text) => setListSearch({ q: text.trim() ? text : undefined }),
        }}
        // Select sits in the project's own ⋮, which holds the reading of all its accounts too.
        massSelect={null}
        primary={
          <>
            {newTally}
            <ProjectReadsMenu reads={reads} massSelect={{ on: massSelect, onToggle: () => toggleMassSelect() }} />
          </>
        }
      />
      <ReadsNote reads={reads} />
      <div ref={listBox} aria-hidden className="h-0 w-full shrink-0" />
      <EnterOnDoubleClick onEnter={goToTally}>
        <CrmTable<Column>
          columns={[
            { key: "account", label: "Account", column: "main", className: "min-w-40" },
            ...shownColumns.map(({ key, label, className }) => ({ key, label, column: "meta" as const, className: cn(TIGHT_COLUMN, className) })),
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
            massSelect ? { noun: "tallies", disabled: ids.length === 0, checked: selection.selectAllState(ids), onToggle: () => selection.toggleVisible(ids) } : null
          }
          empty={
            rows.length > 0
              ? null
              : q
                ? "No tallies match that."
                : network === "tiktok"
                  ? "No accounts in this project yet. Paste a TikTok account into Tally an account to count its videos."
                  : "No accounts in this project yet. Paste an Instagram account into Tally an account to count its reels, carousels and photos."
          }
        >
          {rows.map((row) => (
            <CrmTableRow
              key={row.id}
              open={row.id === search.open}
              label={row.name}
              tick={{ shown: massSelect, ticked: selection.selected.has(row.id), onToggle: () => selection.toggle(row.id) }}
              onOpen={() => pick(row.id)}
              cog={false}
              onRightClick={(x, y) => setRightClick({ id: row.id, x, y })}
            >
              <MainCell
                lead={<ChannelAvatar url={row.avatarUrl} className="size-8 shrink-0" />}
                name={row.name}
                line={lineOf(row)}
              >
                {row.pinned ? <PinnedMark /> : null}
                <span hidden {...rowMark(row.id)} />
              </MainCell>
              {shownColumns.map(({ key, className }) => (
                <TableCell key={key} column="mutedMeta" className={cn(TIGHT_COLUMN, "tabular-nums", className)}>
                  {cellOf(row, key)}
                </TableCell>
              ))}
              <TableCell column="actions" className={cn(TIGHT_COLUMN, "text-right")}>
                <PinButton name={row.name} pinned={row.pinned} onPin={() => pin(row)} />
                <Button type="button" variant="ghost" size="icon-sm" aria-label={`Delete ${row.name}`} className="hover:text-destructive" onClick={() => setDeleting([row])}>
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
        <IgTallySummary key={openRow.id} row={openRow} rating={ratings.get(openRow.id)} onOpen={() => goToTally(openRow.id)} />
      ) : (
        <EmptyRecord
          title="Tally"
          icon={<UserRoundSearchIcon aria-hidden />}
          line={rows.length ? "Click a tally to see it here." : "Tally an account to see it here."}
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
        title={shownDeleting && shownDeleting.length === 1 ? `Delete ${shownDeleting[0].name}?` : `Delete ${shownDeleting?.length ?? 0} tallies?`}
        description={`Every run and every post read of it goes too. The account on ${words.app} is not touched, and it can be tallied again any time.`}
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

/** One saved tally on the right: its notes, posts, followers and Rating, then its runs, with Open tally at its foot. */
function IgTallySummary({ row, rating, onOpen }: { row: IgTallyListRow; rating: IgRating | undefined; onOpen: () => void }) {
  const words = TRACKER_WORDS[row.network]
  return (
    <RecordFrame
      avatar={<ChannelAvatar url={row.avatarUrl} className="size-6" />}
      title={row.name}
      line={row.isSample ? "Sample" : `@${row.handle}`}
      hideLabel="Hide the tally"
      body={
        <div className="grid grid-cols-[minmax(0,1fr)]">
          <TallyNotesCard id={row.id} notes={row.notes} save={saveIgTallyNotes} />
          <PanelCard icon={<ImageIcon />} storageId="ig-tally-summary-posts" title="Posts">
            <DetailRows>
              {kindsOf(row.network).map((kind) => (
                <DetailRow key={kind} label={words.kinds[kind]} value={row.totals[kind].posts.toLocaleString("en-US")} />
              ))}
              <DetailRow label="Followers" value={formatCount(row.followers)} />
              <DetailRow label="Follower growth" value={followerGrowthText(row.followersWeek, row.followersSince, row.runs)} />
              <DetailRow label="Last posted" value={daysAgoText(daysSince(row.lastPostAt))} />
              <DetailRow label="Rating" value={<RatingBadge rating={rating} />} />
              {rating ? <DetailRow label="Engagement" value={engagementPer100(rating.engagement, { followers: true, network: row.network })} /> : null}
            </DetailRows>
            {rating ? (
              <DetailNote>
                Rated by engagement, likes plus comments for every 100 {row.network === "tiktok" ? "views" : "followers"}, against the account on the list with the most, which is a 10: half as much is a 5.
              </DetailNote>
            ) : null}
          </PanelCard>
          <PanelCard icon={<HistoryIcon />} storageId="ig-tally-summary-runs" title="Runs" meta={row.runs}>
            <DetailRows>
              <DetailRow label="Last run" value={lastRunText(row)} />
              <DetailRow label="Project" value={row.projectName ?? "None"} />
              <DetailRow label="Daily check" value={row.dailyCheck ? "On" : "Off"} />
            </DetailRows>
          </PanelCard>
        </div>
      }
      footer={
        <>
          <FooterState>
            <span className="text-muted-foreground">{row.isSample ? "Made-up numbers" : row.dailyCheck ? "Checked every day" : "Runs again every week"}</span>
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
 * Tally an account: the accounts box and the project, as every New dropdown
 * is drawn. One account opens straight away and is read at once;
 * several at once (Part 15) are saved and wait their turn on the list. A
 * wrong one refuses the whole box with its sentence, so nothing is half made.
 */
function NewIgTally({
  network,
  projects,
  projectHere,
  onMade,
  onAdded,
}: {
  network: TrackerNetwork
  projects: ProjectRow[]
  /** The project whose accounts are showing, or `NO_PROJECT`; none on the Projects table. */
  projectHere: string | undefined
  onMade: (id: string) => void
  onAdded: () => void
}) {
  const [open, setOpen] = React.useState(false)
  // A pasted link waits until it is added (coming-back.md).
  const [text, setText] = useKept(keptKey("ig-tracker-link", useKeptOwner(), network), "", isString)
  // The project last picked here is kept in this browser, as on YT Channel Tracker's.
  const projectIds = React.useMemo(() => [NO_PICK, ...projects.map((project) => project.id)], [projects])
  const [lastProject, setLastProject] = useRememberedChoice<string>("content-ig-tally-new-project", NO_PICK, projectIds)
  // Inside a project the window opens on that project until another is picked; on the Projects table, on the last one picked.
  const [picked, setPicked] = React.useState(false)
  const here = projectHere === NO_PROJECT ? null : projects.some((project) => project.id === projectHere) ? (projectHere ?? null) : undefined
  const projectId = !picked && here !== undefined ? here : lastProject === NO_PICK ? null : lastProject
  const [invalid, setInvalid] = React.useState(false)
  const [run, busy] = useAsyncAction(getIgTrackerErrorMessage)

  async function submit() {
    const read = readAccounts(text, network)
    if ("refused" in read) {
      setInvalid(true)
      showErrorToast(read.refused)
      return
    }
    setInvalid(false)
    await run(async () => {
      const made = await tallyIgAccounts(text, projectId, network)
      setOpen(false)
      setText("")
      // Something only partly done says the part that was not done (UI standard: no success toasts).
      if (made.refused) showErrorToast(made.refused)
      if (made.id) onMade(made.id)
      else onAdded()
    })
  }

  return (
    <NewRecordDropdown
      label="Tally an account"
      open={open}
      onOpenChange={(next) => {
        if (busy) return
        if (next) setPicked(false)
        setOpen(next)
      }}
      submitLabel={busy ? "Adding…" : "Tally it"}
      busy={busy}
      onSubmit={() => void submit()}
      trigger={
        <DashboardToolbarButton type="button" aria-label="Tally an account">
          <PlusIcon className="size-4" />
          <span className="@max-3xl:sr-only">Tally an account</span>
        </DashboardToolbarButton>
      }
    >
      <div className="grid gap-2">
        <Label htmlFor="ig-tally-accounts">Accounts</Label>
        <Textarea
          id="ig-tally-accounts"
          autoFocus
          value={text}
          maxLength={4_000}
          placeholder={`@handle, or ${network === "tiktok" ? "tiktok.com/@handle" : "instagram.com/handle"}. Several: one a line.`}
          aria-invalid={invalid || undefined}
          disabled={busy}
          onChange={(event) => setText(event.target.value)}
          onBlur={() => setInvalid(Boolean(text.trim()) && "refused" in readAccounts(text, network))}
        />
      </div>
      <ProjectSelect
        id="ig-tally-project"
        value={projectId}
        projects={projects}
        onChange={(next) => {
          setPicked(true)
          setLastProject(next ?? NO_PICK)
        }}
        disabled={busy}
      />
      {busy ? (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2Icon className="size-3.5 animate-spin" aria-hidden />
          Adding it.
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">
          One account opens and reads its newest 100 {network === "tiktok" ? "videos" : "posts"}. Up to {ACCOUNTS_AT_ONCE} at once are saved and read in turn. An account already saved runs again
          in place.
        </p>
      )}
    </NewRecordDropdown>
  )
}
