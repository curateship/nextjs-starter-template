import * as React from "react"
import { Link } from "@tanstack/react-router"
import {
  FolderOpenIcon,
  FolderIcon,
  TvMinimalPlayIcon,
  UserRoundSearchIcon,
  type LucideIcon,
  EyeIcon,
  TvIcon,
} from "lucide-react"

import { PinButton } from "@/components/content-app/pin-button"
import { pinMenuItem, PinnedMark } from "@/components/content-app/pinned-mark"
import { useProjectPins } from "@/components/content-app/use-project-pins"
import { pinnedFirst } from "@/lib/content-app/pinned-first"
import type { ProjectRow } from "@/lib/api/social/projects"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { CrmRowMenu } from "@/components/crm/crm-row"
import { CrmTable, CrmTableRow, MainCell } from "@/components/crm/crm-table"
import { EmptyRecord, FooterState, RecordFrame } from "@/components/crm/record-frame"
import { EnterOnDoubleClick, rowMark } from "@/components/content-app/enter-on-double-click"
import { ListHeader } from "@/components/content-app/list-header"
import { ColumnsMenu } from "@/components/content-app/channel-tracker/columns-menu"
import { ChannelAvatar, dollarsText } from "@/components/content-app/channel-tracker/tally-parts"
import { BackToList } from "@/components/content-app/channel-tracker/tally-screen"
import { TIGHT_COLUMN } from "@/components/content-app/tight-column"
import { DetailRow, DetailRows } from "@/components/dashboard-page/detail-rows"
import { PanelCard } from "@/components/shared/panel-card"
import { MiddleHeading, PanelReopenButton } from "@/components/shared/three-panels"
import { Hint } from "@/components/social/hint"
import { Button } from "@/components/ui/button"
import { TableCell } from "@/components/ui/table"
import { getTrackerErrorMessage, loadProjectMedians } from "@/lib/api/content-app/channel-tracker"
import { getIgTrackerErrorMessage, loadIgProjectMedians } from "@/lib/api/content-app/ig-tracker"
import { NO_PROJECT_NAME, projectSums, type ProjectChannel, type ProjectMedian, type ProjectSum, type ProjectTally } from "@/lib/content-app/channel-tracker/project-sums"
import { NO_PROJECT, TOOL_LABELS, type ToolSearch } from "@/lib/content-app/channel-tracker/tools-search"
import { useHiddenColumns } from "@/lib/content-app/hidden-columns"
import { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import { narrowerThan, useBoxWidth } from "@/lib/content-app/use-box-width"
import { useLoad } from "@/lib/hooks/use-load"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { useListSearchNavigate, useOpenRecord } from "@/lib/nav/list-search"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"
import { formatCount } from "@/lib/viral/creators"
import { ProjectPictureTile } from "@/components/content-app/record-picture"
import { STACK_PICTURES } from "@/lib/content-app/editors"

type Column = "project" | "channels" | "average" | "median"
type FigureColumn = Exclude<Column, "project">

/**
 * The columns the ⋮ can hide; the project's name always shows. Three short figures fit beside a name of 12
 * letters from a 512px middle, so all three come in together, as the channel list's Rating does.
 */
const FIGURE_COLUMNS: ReadonlyArray<{ key: FigureColumn; label: string; className: string }> = [
  { key: "channels", label: "Channels", className: "hidden md:hidden @lg:table-cell" },
  // Every view over every video, all sides pooled (Tyler, 2 Dec 2026: "Average views per video as a whole").
  { key: "average", label: "Avg views", className: "hidden md:hidden @lg:table-cell" },
  // The middle video's views, which one viral video does not lift (Tyler, 2 Dec 2026, "Median views a video").
  { key: "median", label: "Median views", className: "hidden md:hidden @[39rem]:table-cell" },
]
const FIGURE_KEYS: readonly FigureColumn[] = FIGURE_COLUMNS.map((column) => column.key)
const ALL_COLUMNS: readonly Column[] = ["project", ...FIGURE_KEYS]
/** Under this width no figure column shows, so a row says them under its name (`@lg`, 32rem). */
const COLUMNS_FROM_PX = 512
const sortStartsOn = (column: Column) => (column === "project" ? "asc" : "desc")

/** The trackers with a Projects table, and what each calls its tallies. */
type TrackerKey = "yt-channel" | "ig-account" | "tiktok-account"

/**
 * YT Channel Tracker's words and reads, and IG Account Tracker's (Tyler,
 * 2 Dec 2026, of IG Account Tracker: "do the same feature"). Each keeps its
 * own sort, hidden columns and medians' read in this browser.
 */
const TRACKERS: Record<
  TrackerKey,
  {
    one: string
    many: string
    title: string
    /** What it counts, for a channel or account with none of them. */
    counts: string
    icon: LucideIcon
    storageKey: string
    mediansRead: string
    loadMedians: () => Promise<ProjectMedian[]>
    errorMessage: (error: unknown) => string
    emptyLine: string
    newLine: string
  }
> = {
  "yt-channel": {
    one: "channel",
    many: "channels",
    title: "Channels",
    counts: "videos",
    icon: TvMinimalPlayIcon,
    storageKey: "content-yt-tracker-projects",
    mediansRead: "content-channel-tally-medians",
    loadMedians: loadProjectMedians,
    errorMessage: getTrackerErrorMessage,
    emptyLine: "No tallies yet. Paste a channel into Tally a channel to count its long videos and Shorts.",
    newLine: "Tally a channel to see its project here.",
  },
  "ig-account": {
    one: "account",
    many: "accounts",
    title: "Accounts",
    counts: "reels",
    icon: UserRoundSearchIcon,
    storageKey: "content-ig-tracker-projects",
    mediansRead: "content-ig-tally-medians",
    loadMedians: () => loadIgProjectMedians("instagram"),
    errorMessage: getIgTrackerErrorMessage,
    emptyLine: "No tallies yet. Paste an Instagram account into Tally an account to count its reels, carousels and photos.",
    newLine: "Tally an account to see its project here.",
  },
  // TikTok Account Tracker's, the same table (Features task Part 3).
  "tiktok-account": {
    one: "account",
    many: "accounts",
    title: "Accounts",
    counts: "videos",
    icon: UserRoundSearchIcon,
    storageKey: "content-tiktok-tracker-projects",
    mediansRead: "content-tiktok-tally-medians",
    loadMedians: () => loadIgProjectMedians("tiktok"),
    errorMessage: getIgTrackerErrorMessage,
    emptyLine: "No tallies yet. Paste a TikTok account into Tally an account to count its videos.",
    newLine: "Tally an account to see its project here.",
  },
}

/** "84.6k", or "-" with nothing to count. */
function viewsText(views: number | null | undefined): string {
  return views === null || views === undefined ? "-" : formatCount(Math.round(views))
}

/** "3 channels", "1 account". */
function countText(count: number, words: { one: string; many: string }) {
  return `${count} ${count === 1 ? words.one : words.many}`
}

/**
 * YT Channel Tracker's and IG Account Tracker's first screen (Tyler, 2 Dec
 * 2026: "Add a dashboard for YT channel tracker that it shows a project table
 * instead of all the channels", then of IG Account Tracker, "do the same
 * feature"): a row per project with saved tallies, then No project. One click
 * shows the project on the right, a double click opens its tallies
 * (`?project=<id>`), the list every tally used to be on.
 */
export function TrackerProjects({
  tool,
  tallies,
  projects: savedProjects,
  search,
  frame,
  newTally,
}: {
  tool: TrackerKey
  /** The saved tallies, as `ytProjectTally` or `igProjectTally` count them. */
  tallies: ProjectTally[]
  /** Every project, for its pin: the one the Projects dashboard shows too. */
  projects: ProjectRow[]
  search: ToolSearch
  frame: CrmFrame
  /** Tally a channel or Tally an account, the one primary button. */
  newTally: React.ReactNode
}) {
  const tracker = TRACKERS[tool]
  const setListSearch = useListSearchNavigate()
  const setOpen = useOpenRecord()
  // Read again whenever a tally's run lands, so the median moves with the table's other figures.
  const runsKey = tallies.map((tally) => `${tally.id}:${tally.lastRunAt ?? ""}:${tally.projectId ?? ""}`).join("|")
  const medianRead = useLoad(tracker.loadMedians, tracker.errorMessage, { remember: tracker.mediansRead, keys: [runsKey] })
  const medians = React.useMemo(() => new Map((medianRead.data ?? []).map((row) => [row.projectId ?? NO_PROJECT, row.median])), [medianRead.data])
  // Only the median comes from this read, so a failed one leaves the table up with "-" there and says why.
  React.useEffect(() => {
    if (medianRead.error) showErrorToast(medianRead.error)
  }, [medianRead.error])
  const q = search.q ?? ""
  const { sort, direction, toggleSort } = useRememberedTableSort<Column>(tracker.storageKey, ALL_COLUMNS, { sort: "channels", direction: "desc" }, sortStartsOn)
  const [hiddenColumns, toggleColumn] = useHiddenColumns<FigureColumn>(`${tracker.storageKey}-hidden-columns`, FIGURE_KEYS)
  const figureColumns = FIGURE_COLUMNS.map((column) => (column.key === "channels" ? { ...column, label: tracker.title } : column))
  const shownColumns = figureColumns.filter((column) => !hiddenColumns.has(column.key))
  const [listBox, listWidth] = useBoxWidth()
  const onPhone = narrowerThan(listWidth, COLUMNS_FROM_PX)
  const [rightClick, setRightClick] = React.useState<{ id: string; x: number; y: number } | null>(null)

  const sums = React.useMemo(() => projectSums(tallies), [tallies])
  const { projects, pin } = useProjectPins(savedProjects)
  const pinned = React.useMemo(() => new Set(projects.filter((project) => project.pinned).map((project) => project.id)), [projects])
  const rows = React.useMemo(() => {
    const needle = q.trim().toLowerCase()
    const sign = direction === "asc" ? 1 : -1
    const value = (row: ProjectSum): number | string => {
      if (sort === "project") return row.name.toLowerCase()
      if (sort === "channels") return row.channels.length
      if (sort === "average") return row.viewsPerVideo ?? -1
      return medians.get(row.id) ?? -1
    }
    const sorted = sums
      .filter((row) => !needle || row.name.toLowerCase().includes(needle))
      .sort((a, b) => {
        // No project stays last whatever the sort, as the list of what is not filed.
        const unfiled = Number(a.id === NO_PROJECT) - Number(b.id === NO_PROJECT)
        if (unfiled) return unfiled
        const left = value(a)
        const right = value(b)
        const order = typeof left === "string" ? left.localeCompare(String(right)) : left - Number(right)
        return order * sign || a.name.localeCompare(b.name)
      })
    return pinnedFirst(sorted, (row) => pinned.has(row.id))
  }, [direction, medians, pinned, q, sort, sums])
  const ids = rows.map((row) => row.id)
  const openRow = sums.find((row) => row.id === search.open) ?? null

  // The right panel is never empty: the first row opens while none of the table's is.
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
  const openChannels = (id: string) => setListSearch({ project: id, open: undefined, q: undefined })

  /** On a phone, where no figure column shows, the row says them under its name. */
  const lineOf = (row: ProjectSum) => (onPhone ? `${countText(row.channels.length, tracker)} · Avg ${viewsText(row.viewsPerVideo)}` : undefined)

  const middle = (
    <>
      <ListHeader
        tabs={<TrackerListHeading tool={tool} search={search} projects={[]} />}
        end={<PanelReopenButton side="right" label="Show the project" />}
        menuLabel="More for projects"
        search={{
          name: "tracker-project-search",
          label: "Search projects by name",
          placeholder: "Search projects",
          value: q,
          onChange: (text) => setListSearch({ q: text.trim() ? text : undefined }),
        }}
        massSelect={null}
        primary={newTally}
      />
      {/* The box whose width says whether any column shows; it takes no room of its own. */}
      <div ref={listBox} aria-hidden className="h-0 w-full shrink-0" />
      <EnterOnDoubleClick onEnter={openChannels}>
        <CrmTable<Column>
          columns={[
            { key: "project", label: "Project", column: "main", className: "min-w-40" },
            ...shownColumns.map(({ key, label, className }) => ({ key, label, column: "meta" as const, className: cn(TIGHT_COLUMN, className) })),
            // The ⋮ over the open buttons: a tick per column to hide or show it, as on the channel list.
            {
              key: "columns",
              sortable: false,
              column: "meta",
              className: cn(TIGHT_COLUMN, "w-px text-right"),
              label: <ColumnsMenu columns={figureColumns} hidden={hiddenColumns} onToggle={toggleColumn} />,
            },
          ]}
          sort={sort}
          direction={direction}
          onSort={toggleSort}
          actions={false}
          select={null}
          empty={
            rows.length > 0
              ? null
              : q
                ? "No projects match that."
                : tracker.emptyLine
          }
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
                // The project's own picture (`project-and-flow-pictures.md`); No project has none. Its channels' pictures
                // stand in the Channels column.
                lead={
                  row.id === NO_PROJECT ? undefined : <ProjectPictureTile projectId={row.id} name={row.name} size="sm" />
                }
                name={row.name}
                line={lineOf(row)}
              >
                {pinned.has(row.id) ? <PinnedMark /> : null}
                <span hidden {...rowMark(row.id)} />
              </MainCell>
              {shownColumns.map(({ key, className }) => (
                <TableCell key={key} column="mutedMeta" className={cn(TIGHT_COLUMN, "tabular-nums", className)}>
                  {key === "channels" ? <ChannelStack channels={row.channels} /> : key === "average" ? viewsText(row.viewsPerVideo) : viewsText(medians.get(row.id))}
                </TableCell>
              ))}
              <TableCell column="actions" className={cn(TIGHT_COLUMN, "text-right")}>
                {/* No project is the list of what is not filed, so there is nothing to pin. */}
                {row.id === NO_PROJECT ? null : (
                  <PinButton name={row.name} pinned={pinned.has(row.id)} onPin={() => pin(row.id, !pinned.has(row.id))} />
                )}
                <Hint label={`Open ${tracker.many}`}>
                  <Button type="button" variant="ghost" size="icon-sm" aria-label={`Open ${row.name}'s ${tracker.many}`} onClick={() => openChannels(row.id)}>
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
          items={[
            { label: `Open ${tracker.many}`, icon: <FolderOpenIcon className="size-4" />, onSelect: () => openChannels(rightClick.id) },
            // No project is the list of what is not filed, so there is nothing to pin.
            ...(rightClick.id === NO_PROJECT ? [] : [pinMenuItem(pinned.has(rightClick.id), () => pin(rightClick.id, !pinned.has(rightClick.id)))]),
          ]}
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
        <ProjectSummary key={openRow.id} tool={tool} row={openRow} median={medians.get(openRow.id)} onOpen={() => openChannels(openRow.id)} />
      ) : (
        <EmptyRecord
          title="Project"
          icon={<FolderIcon aria-hidden />}
          line={rows.length ? "Click a project to see it here." : tracker.newLine}
          loading={Boolean(firstId)}
          hideLabel="Hide the project"
        />
      ),
    },
  })
}

/** A project's name, or No project. A project deleted since reads as "Project". */
function projectName(id: string, projects: readonly { id: string; name: string }[]) {
  return id === NO_PROJECT ? NO_PROJECT_NAME : (projects.find((project) => project.id === id)?.name ?? "Project")
}

/**
 * A tracker list's heading: the tool's name on the Projects table, and inside
 * a project the way back to the table, with that project picked on it, then
 * the project's name.
 */
export function TrackerListHeading({ tool, search, projects }: { tool: TrackerKey; search: ToolSearch; projects: readonly { id: string; name: string }[] }) {
  if (!search.project) return <MiddleHeading icon={TRACKERS[tool].icon} label={TOOL_LABELS[tool]} />
  return <BackToList search={search} open={search.project} title={projectName(search.project, projects)} />
}

/**
 * The Channels column: the first four channels' pictures (`STACK_PICTURES`, the Editors tables' too), best views a video
 * first, each over the one before, then a last circle with how many there are
 * in all (Tyler, 2 Dec 2026, "Channel pictures in row", "put 5 avatr instead
 * of 3"; 3 Dec 2026: "move the avatars to the channels col. THe last avaatar
 * should show the total amount").
 */
function ChannelStack({ channels }: { channels: ProjectChannel[] }) {
  const circle = "flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted ring-2 ring-card"
  return (
    <span className="inline-flex items-center align-middle">
      {channels.slice(0, STACK_PICTURES).map((channel, index) => (
        <span key={channel.id} aria-hidden className={cn(circle, index > 0 && "-ml-2.5")}>
          <ChannelAvatar url={channel.avatarUrl} className="size-7" />
        </span>
      ))}
      <span className={cn(circle, channels.length > 0 && "-ml-2.5", "text-[11px] font-medium text-foreground tabular-nums")}>
        {channels.length.toLocaleString("en-US")}
      </span>
    </span>
  )
}

/** A channel's figure on the project's panel: its views a video, or why it has none. */
function channelValue(channel: ProjectChannel, tool: TrackerKey) {
  if (channel.isSample) return "Sample"
  if (!channel.read) return "Not read yet"
  if (channel.viewsPerVideo === null || channel.viewsPerVideo === undefined) return `No ${TRACKERS[tool].counts} counted`
  return `${viewsText(channel.viewsPerVideo)} avg views`
}

/**
 * What a channel earned, every side added up, in green (Tyler, 2 Dec 2026: "put the total money made in green
 * here"), "Not monetized" in grey when no side is past YouTube's bar, and nothing for the sample's made-up numbers
 * or with no CPM.
 */
function ChannelEarned({ channel }: { channel: ProjectChannel }) {
  if (channel.isSample || channel.earned === null) return null
  if (!channel.monetized) return <span className="shrink-0 text-xs text-muted-foreground">Not monetized</span>
  return <span className="shrink-0 text-xs text-emerald-600 tabular-nums dark:text-emerald-400">{dollarsText(channel.earned)}</span>
}

/** One project on the right: its views, then its channels or accounts, and Open channels or Open accounts at its foot. */
function ProjectSummary({ tool, row, median, onOpen }: { tool: TrackerKey; row: ProjectSum; median: number | undefined; onOpen: () => void }) {
  const tracker = TRACKERS[tool]
  return (
    <RecordFrame
      // The project's own picture beside its name, and no count under it: the Channels card says how many (Tyler,
      // 3 Dec 2026: "remove this amount", "put the avatar beside title"). No project keeps the folder.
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
          <PanelCard icon={<EyeIcon />} storageId={`${tool}-tracker-project-views`} title="Views">
            <DetailRows>
              <DetailRow label="Avg views" value={viewsText(row.viewsPerVideo)} />
              <DetailRow label="Median views" value={viewsText(median)} />
            </DetailRows>
          </PanelCard>
          <PanelCard icon={<TvIcon />} storageId={`${tool}-tracker-project-channels`} title={tracker.title} meta={row.channels.length}>
            <ul className="grid">
              {row.channels.map((channel) => (
                // The name on a line of its own and its figure under it, so the narrowest panel reads more than
                // "Wann…" beside "454.1k avg". Each is a link to its tally (Tyler, 2 Dec 2026: "make these linkable").
                <li key={channel.id}>
                  <Link
                    to="/admin/projects"
                    search={{ tool, tally: channel.id }}
                    className={cn("-mx-1.5 flex min-w-0 items-center gap-2 rounded-md px-1.5 py-0.5 hover:bg-muted", focusRingInset)}
                  >
                    <ChannelAvatar url={channel.avatarUrl} className="size-7 shrink-0" />
                    <span className="grid min-w-0 flex-1">
                      {/* Two lines before "…": one cut "Maximiniano Nas…" and "REAL THAILAND …" (Polish/07 Part 18). */}
                      <span className="line-clamp-2 text-sm leading-snug break-words">{channel.title}</span>
                      {/* The money at the right of the second line, so the name keeps the whole width: beside the
                          name it cut "Wanna Walk" to "Wa…" in the narrowest panel at 1280. */}
                      <span className="flex flex-wrap items-baseline justify-between gap-x-2">
                        <span className="text-xs text-muted-foreground tabular-nums">{channelValue(channel, tool)}</span>
                        <ChannelEarned channel={channel} />
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </PanelCard>
        </div>
      }
      footer={
        <>
          <FooterState>
            <span className="text-muted-foreground">{row.id === NO_PROJECT ? `${tracker.title} filed under no project` : "Runs again every week"}</span>
          </FooterState>
          <Button type="button" onClick={onOpen}>
            <FolderOpenIcon />
            Open {tracker.many}
          </Button>
        </>
      }
    />
  )
}
