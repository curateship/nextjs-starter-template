import * as React from "react"
import { Link } from "@tanstack/react-router"
import { ChartNoAxesColumnIcon, EyeIcon, FolderIcon, FolderOpenIcon, type LucideIcon, TvIcon, TvMinimalPlayIcon, UserRoundSearchIcon } from "lucide-react"

import { ChannelAvatar, dollarsText, Fact } from "@/components/content-app/channel-tracker/tally-parts"
import { useLocalList } from "@/components/content-app/local-list"
import { pinAction } from "@/components/content-app/pin-button"
import { PinnedMark } from "@/components/content-app/pinned-mark"
import { ProjectPictureTile } from "@/components/content-app/record-picture"
import { useProjectPins } from "@/components/content-app/use-project-pins"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyFact, PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { STATUS_DOT } from "@/components/shared/status-label"
import { NoneCell } from "@/components/shared/table-cells"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { useRecordWork } from "@/components/shared/three-panel/record-actions"
import { RecordsList } from "@/components/shared/three-panel/records-list"
import { Skeleton } from "@/components/ui/skeleton"
import { getTrackerErrorMessage, loadProjectMedians } from "@/lib/api/content-app/channel-tracker"
import { getIgTrackerErrorMessage, loadIgProjectMedians } from "@/lib/api/content-app/ig-tracker"
import type { ProjectRow } from "@/lib/api/social/projects"
import { projectSums, type ProjectChannel, type ProjectMedian, type ProjectSum, type ProjectTally } from "@/lib/content-app/channel-tracker/project-sums"
import { NO_PROJECT, TOOL_LABELS, type ToolSearch } from "@/lib/content-app/channel-tracker/tools-search"
import { STACK_PICTURES } from "@/lib/content-app/editors"
import { pinnedFirst } from "@/lib/content-app/pinned-first"
import { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import { useLoad } from "@/lib/hooks/use-load"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { useListSearchNavigate } from "@/lib/nav/list-search"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"
import { formatCount } from "@/lib/viral/creators"

type Column = "project" | "channels" | "average" | "median"
const COLUMNS: readonly Column[] = ["project", "channels", "average", "median"]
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

/** "84.6k", or null with nothing to count. */
const viewsText = (views: number | null | undefined) => (views === null || views === undefined ? null : formatCount(Math.round(views)))

/** "3 channels", "1 account". */
const countText = (count: number, words: { one: string; many: string }) => `${count} ${count === 1 ? words.one : words.many}`

/** The icon and name over a tracker's Projects table. A project opened from it has its own (`project-heading.tsx`). */
export const trackerHeading = (tool: TrackerKey) => ({ icon: TRACKERS[tool].icon, label: TOOL_LABELS[tool] })

/**
 * YT Channel Tracker's and IG Account Tracker's first list (Tyler, 2 Dec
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
  // Read again whenever a tally's run lands, so the median moves with the table's other figures.
  const runsKey = tallies.map((tally) => `${tally.id}:${tally.lastRunAt ?? ""}:${tally.projectId ?? ""}`).join("|")
  const medianRead = useLoad(tracker.loadMedians, tracker.errorMessage, { remember: tracker.mediansRead, keys: [runsKey] })
  const medians = React.useMemo(() => new Map((medianRead.data ?? []).map((row) => [row.projectId ?? NO_PROJECT, row.median])), [medianRead.data])
  // Only the median comes from this read, so a failed one leaves the table up with None there and says why.
  React.useEffect(() => {
    if (medianRead.error) showErrorToast(medianRead.error)
  }, [medianRead.error])
  /** The median while it is read: a grey bar, then its number or None. */
  const medianReading = medianRead.data === null && !medianRead.error
  const q = search.q ?? ""
  const { sort, direction, toggleSort, usualSort, resetSort } = useRememberedTableSort<Column>(tracker.storageKey, COLUMNS, { sort: "channels", direction: "desc" }, sortStartsOn)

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
  const openRow = sums.find((row) => row.id === search.open) ?? null

  const work = useRecordWork({ describeError: tracker.errorMessage, refresh: async () => undefined })
  const { list, shown, pager } = useLocalList({
    noun: { one: "project", many: "projects" },
    rows,
    nameOf: (row) => row.name,
    search,
    known: openRow !== null,
    filterKey: q,
    sortKey: `${sort}|${direction}`,
    work,
    describeError: tracker.errorMessage,
  })
  const openChannels = (id: string) => setListSearch({ project: id, open: undefined, q: undefined, page: undefined })
  const actionsOf = (row: ProjectSum): RecordAction[] => [
    { tick: "open", label: `Open ${tracker.many}`, short: "Open", icon: FolderOpenIcon, primary: true, act: () => openChannels(row.id) },
    // No project is the list of what is not filed, so there is nothing to pin.
    ...(row.id === NO_PROJECT ? [] : [pinAction(pinned.has(row.id), () => pin(row.id, !pinned.has(row.id)))]),
  ]

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    middle: (
      <RecordsList<ProjectSum, Column>
        name={tracker.storageKey}
        list={list}
        rows={shown}
        heading={trackerHeading(tool)}
        search={{ value: q, label: "Search projects by name" }}
        primary={newTally}
        main={{
          key: "project",
          label: "Project",
          cell: (row) => ({
            name: row.name,
            // No project has no image. Its channels' images stand in the Channels column.
            lead: row.id === NO_PROJECT ? undefined : <ProjectPictureTile projectId={row.id} name={row.name} size="sm" />,
            // On a phone, where no figure shows.
            line: <span className="@lg:hidden">{`${countText(row.channels.length, tracker)} · ${viewsText(row.viewsPerVideo) ?? "no"} avg views`}</span>,
            children: pinned.has(row.id) ? <PinnedMark /> : null,
          }),
        }}
        columns={[
          { key: "channels", label: tracker.title, className: "hidden md:hidden @lg:table-cell", cell: (row) => <ChannelStack channels={row.channels} /> },
          // Every view over every video, all sides pooled (Tyler, 2 Dec 2026: "Average views per video as a whole").
          { key: "average", label: "Avg views", className: "hidden md:hidden @lg:table-cell", cellClassName: "tabular-nums", cell: (row) => viewsText(row.viewsPerVideo) ?? <NoneCell /> },
          // The middle video's views, which one viral video does not lift (Tyler, 2 Dec 2026, "Median views a video").
          { key: "median", label: "Median views", className: "hidden md:hidden @[39rem]:table-cell", cellClassName: "tabular-nums", cell: (row) => viewsText(medians.get(row.id)) ?? (medianReading ? <Skeleton className="h-4 w-12" /> : <NoneCell />) },
        ]}
        sort={sort}
        direction={direction}
        onSort={toggleSort}
        usualSort={usualSort}
        onSortReset={resetSort}
        actions={actionsOf}
        rowIcons={["pin"]}
        bulk={null}
        onEnter={openChannels}
        empty={sums.length ? <NoMatches words={q} noun="projects" onClear={() => setListSearch({ q: undefined, page: undefined })} /> : tracker.emptyLine}
        pager={pager}
      />
    ),
    right: {
      label: "Project",
      showLabel: "Show the project",
      content: openRow ? (
        <ProjectSummary key={openRow.id} tool={tool} row={openRow} median={medianReading ? "reading" : medians.get(openRow.id)} actions={actionsOf(openRow)} />
      ) : (
        <EmptyRecord title="Project" icon={<FolderIcon aria-hidden />} line={sums.length ? NO_MATCH_LINE : tracker.newLine} loading={rows.length > 0} hideLabel="Hide the project" />
      ),
    },
  })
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
  return `${formatCount(Math.round(channel.viewsPerVideo))} avg views`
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

/** One project on the right: its views, then its channels or accounts, each a way to its tally. */
function ProjectSummary({ tool, row, median, actions }: { tool: TrackerKey; row: ProjectSum; median: number | "reading" | undefined; actions: RecordAction[] }) {
  const tracker = TRACKERS[tool]
  const filed = row.id !== NO_PROJECT
  return (
    <RecordFrame
      // The project's own image beside its name, and no count under it: the Channels card says how many (Tyler,
      // 3 Dec 2026: "remove this amount", "put the avatar beside title"). No project keeps the folder.
      avatar={filed ? <ProjectPictureTile projectId={row.id} name={row.name} size="avatar" /> : <FolderIcon aria-hidden className="size-5 text-muted-foreground" />}
      title={row.name}
      status={filed ? { label: "Read again every week", dot: STATUS_DOT.live } : { label: `${tracker.title} filed under no project`, dot: STATUS_DOT.quiet }}
      hideLabel="Hide the project"
      body={
        <>
          <RecordDetails storageId={`${tool}-tracker-project-views`}>
            <PropertyRows>
              <Fact icon={<EyeIcon />} label="Avg views" value={viewsText(row.viewsPerVideo)} />
              {median === "reading" ? (
                <PropertyFact icon={<ChartNoAxesColumnIcon />} label="Median views" value={<Skeleton className="h-4 w-12" />} />
              ) : (
                <Fact icon={<ChartNoAxesColumnIcon />} label="Median views" value={viewsText(median)} />
              )}
            </PropertyRows>
          </RecordDetails>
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
        </>
      }
      footer={<RecordFooter kind="content-tracker-project" defaults={["open", "pin"]} label="More for this project" actions={actions} />}
    />
  )
}
