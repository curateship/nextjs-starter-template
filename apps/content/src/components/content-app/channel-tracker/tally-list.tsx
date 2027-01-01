import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import { Loader2Icon, PlusIcon, TvMinimalPlayIcon } from "lucide-react"

import { ChannelRecord, channelLink } from "@/components/content-app/channel-tracker/channel-record"
import { NewVideos } from "@/components/content-app/channel-tracker/new-videos"
import { ProjectHeading } from "@/components/content-app/channel-tracker/project-heading"
import { useProjectReads } from "@/components/content-app/channel-tracker/project-reads"
import { SavedTallies, useFollowReads } from "@/components/content-app/channel-tracker/saved-tallies"
import { ChannelAvatar, dollarsText, ProjectSelect, totalDollars } from "@/components/content-app/channel-tracker/tally-parts"
import { trackerHeading, TrackerProjects } from "@/components/content-app/channel-tracker/tracker-projects"
import { When } from "@/components/content-app/when"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { RecordFrame } from "@/components/crm/record-frame"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { NewRecordDropdown } from "@/components/shared/new-record-dropdown"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { NoneCell } from "@/components/shared/table-cells"
import { ErrorRow } from "@/components/ui/error-row"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { LoadingRow } from "@/components/ui/loading-row"
import {
  getTrackerErrorMessage,
  loadTallies,
  loadTallyView,
  pinSavedTally,
  removeTallies,
  tallyChannel,
  type TallyListRow,
} from "@/lib/api/content-app/channel-tracker"
import type { ProjectRow } from "@/lib/api/social/projects"
import { CHANNEL_INPUT_ERROR, readChannelInput } from "@/lib/content-app/channel-tracker/channel-input"
import { tallyProject, ytProjectTally } from "@/lib/content-app/channel-tracker/project-sums"
import { viewsPerVideo } from "@/lib/content-app/channel-tracker/tally"
import { NO_PROJECT, type ToolSearch } from "@/lib/content-app/channel-tracker/tools-search"
import { isString, keptKey, useKept, useKeptOwner } from "@/lib/content-app/kept-in-browser"
import { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"
import { useRememberedChoice } from "@/lib/remembered-choice"
import { showErrorToast } from "@/lib/toast/error-toast"
import { formatCount } from "@/lib/viral/creators"
import { TrackerWaiting } from "@/components/content-app/channel-tracker/tracker-waiting"

type Column = "channel" | "long" | "shorts" | "longViews" | "shortsViews" | "average" | "money" | "ran"
const COLUMNS: readonly Column[] = ["channel", "long", "shorts", "longViews", "shortsViews", "average", "money", "ran"]
/** A name starts A to Z; every number starts biggest first. */
const sortStartsOn = (column: Column) => (column === "channel" ? "asc" : "desc")

/** The saved list's read, kept between visits so coming back draws it at once. */
const LIST_READ = "content-channel-tallies"

/** Every view over every video, or null for the sample's made-up numbers and a channel with nothing read. */
const averageOf = (row: TallyListRow) => (row.isSample ? null : viewsPerVideo(row.totals))

/**
 * YT Channel Tracker's saved tallies (Part 3; Tyler, 28 Nov 2026: "results
 * can be saved"). It opens on the Projects table (`TrackerProjects`; Tyler,
 * 2 Dec 2026: "a project table instead of all the channels"), and a project
 * opened there (`?project=<id>`, or `none`) lists its channels
 * (`SavedTallies`): a row per channel with its long videos, Shorts, their
 * views and its money. Tally a channel is the one primary button: a dropdown
 * with the link box and the project it is filed under.
 */
export function TallyList({ search, projects, frame }: { search: ToolSearch; projects: ProjectRow[]; frame: CrmFrame }) {
  const navigate = useNavigate()
  const read = useLoad(loadTallies, getTrackerErrorMessage, { remember: LIST_READ })
  const { data: tallies, setData: setTallies } = read
  // A channel reading: the list and the Projects table follow it as it lands.
  useFollowReads(Boolean(tallies?.some((row) => row.reading)), loadTallies, setTallies)
  const goToTally = (id: string) => void navigate({ to: "/admin/projects", search: { tool: search.tool, tally: id } })
  const newTally = <NewTally projects={projects} projectHere={search.project} onMade={goToTally} />
  const projectTallies = React.useMemo(() => tallies?.map(ytProjectTally) ?? [], [tallies])
  if (!tallies) {
    return (
      <TrackerWaiting
        frame={frame}
        noun="channel"
        {...(search.project ? { tabs: <ProjectHeading search={search} /> } : { heading: trackerHeading("yt-channel") })}
        error={read.error}
        onRetry={read.retry}
        words="Reading your channels"
      />
    )
  }
  if (!search.project) return <TrackerProjects tool="yt-channel" tallies={projectTallies} projects={projects} search={search} frame={frame} newTally={newTally} />
  return (
    <OpenProject
      key={search.project}
      projects={projects}
      tallies={tallies}
      setTallies={setTallies}
      reload={async () => setTallies(await loadTallies())}
      search={search}
      project={search.project}
      frame={frame}
      newTally={newTally}
    />
  )
}

/** One project's page: its Channels tab or its New videos tab, and the reading of all its channels, which both show. */
function OpenProject({
  projects,
  ...page
}: {
  projects: ProjectRow[]
  tallies: TallyListRow[]
  setTallies: React.Dispatch<React.SetStateAction<TallyListRow[] | null>>
  /** Reads the saved tallies again. */
  reload: () => Promise<unknown>
  search: ToolSearch
  project: string
  frame: CrmFrame
  newTally: React.ReactNode
}) {
  const { tallies, search, project, frame, newTally, reload } = page
  const projectId = project === NO_PROJECT ? null : project
  const [version, setVersion] = React.useState(0)
  const reads = useProjectReads(search.tool, projectId, () => {
    void reload().catch((error: unknown) => showErrorToast(getTrackerErrorMessage(error)))
    setVersion((count) => count + 1)
  })
  // The heading sort holds as it was left (Tyler, 29 Nov 2026: "the sorting does not save").
  const sorting = useRememberedTableSort<Column>("content-tally-list", COLUMNS, { sort: "ran", direction: "desc" }, sortStartsOn)
  if (search.feed === "new") {
    // The sample's videos are made up and never on New videos, so it is no choice in the Filter either.
    const channels = tallies.filter((row) => !row.isSample && tallyProject(row).id === project).map((row) => ({ id: row.id, title: row.title }))
    return <NewVideos search={search} projectId={projectId} projects={projects} channels={channels} frame={frame} reads={reads} version={version} newTally={newTally} />
  }
  return (
    <SavedTallies<TallyListRow, Column>
      {...page}
      name="content-tally-list"
      icon={TvMinimalPlayIcon}
      reads={reads}
      nameOf={(row) => row.title}
      searched={(row) => `${row.title} ${row.handle ?? ""}`}
      sorting={sorting}
      startsOn="ran"
      sortBy={{
        channel: (row) => row.title.toLowerCase(),
        long: (row) => row.totals.long.videos,
        shorts: (row) => row.totals.short.videos,
        longViews: (row) => row.totals.long.views,
        shortsViews: (row) => row.totals.short.views,
        average: (row) => averageOf(row) ?? -1,
        money: (row) => totalDollars(row.dollars) ?? -1,
        ran: (row) => (row.lastRunAt ? Date.parse(row.lastRunAt) : 0),
      }}
      main={{
        key: "channel",
        label: "Channel",
        cell: (row) => ({
          // The channel's own image before its name (Tyler, 29 Nov 2026: "Add channel avatar"), an icon when it has none.
          lead: <ChannelAvatar url={row.avatarUrl} className="size-8 shrink-0" />,
          line: <ChannelLine row={row} />,
        }),
      }}
      // Each column comes in at the width where it fits beside a name of 12 letters or more.
      columns={[
        { key: "long", label: "Long videos", className: "hidden md:hidden @2xl:table-cell", cellClassName: "tabular-nums", cell: (row) => row.totals.long.videos.toLocaleString("en-US") },
        { key: "shorts", label: "Shorts", className: "hidden md:hidden @2xl:table-cell", cellClassName: "tabular-nums", cell: (row) => row.totals.short.videos.toLocaleString("en-US") },
        { key: "longViews", label: "Long views", className: "hidden md:hidden @6xl:table-cell", cellClassName: "tabular-nums", cell: (row) => formatCount(row.totals.long.views) },
        { key: "shortsViews", label: "Shorts views", className: "hidden md:hidden @6xl:table-cell", cellClassName: "tabular-nums", cell: (row) => formatCount(row.totals.short.views) },
        // Every view over every video, all sides (Tyler, 29 Nov 2026: "add a col for average view per video").
        {
          key: "average",
          label: "Avg views",
          className: "hidden md:hidden @5xl:table-cell",
          cellClassName: "tabular-nums",
          cell: (row) => {
            const average = averageOf(row)
            return average === null ? <NoneCell /> : formatCount(Math.round(average))
          },
        },
        {
          key: "money",
          label: "Earned",
          className: "hidden md:hidden @3xl:table-cell",
          cellClassName: "tabular-nums",
          cell: (row) => {
            const earned = totalDollars(row.dollars)
            return earned === null ? <NoneCell /> : dollarsText(earned)
          },
        },
        { key: "ran", label: "Last run", className: "hidden md:hidden @lg:table-cell", cell: (row) => (row.reading ? "Reading now" : <When at={row.lastRunAt} />) },
      ]}
      empty="No channels in this project yet. Paste a channel into Tally a channel to count its long videos and Shorts."
      deleteWords="Every run goes too. The channel on YouTube is not touched, and it can be tallied again any time."
      pin={pinSavedTally}
      remove={removeTallies}
      describeError={getTrackerErrorMessage}
      renderRecord={(row, actions) => <SavedTallyPanel key={row.id} row={row} projects={projects} actions={actions} onSaved={reload} />}
    />
  )
}

/** Under a channel's name: what it earned on a phone, where no column shows, and its @handle wider or with no CPM. */
function ChannelLine({ row }: { row: TallyListRow }) {
  const words = row.isSample ? "Sample" : row.handle ? `@${row.handle}` : null
  const earned = row.isSample ? null : totalDollars(row.dollars)
  if (earned === null) return words
  return (
    <>
      <span className="@lg:hidden">Earned {dollarsText(earned)}</span>
      <span className="hidden @lg:inline">{words}</span>
    </>
  )
}

/**
 * One saved tally on the right: the panel the tally itself opens with (`ChannelRecord`), over every video, read
 * again when a run lands. Its name and Open tally show at once, while the figures are read.
 */
function SavedTallyPanel({ row, projects, actions, onSaved }: { row: TallyListRow; projects: ProjectRow[]; actions: RecordAction[]; onSaved: () => Promise<unknown> }) {
  const read = useLoad(() => loadTallyView(row.id), getTrackerErrorMessage, { keys: [row.id, row.lastRunAt, row.reading] })
  const tally = read.data
  if (tally) {
    const [open, ...rest] = actions
    return <ChannelRecord tally={tally} projects={projects} actions={[open, ...channelLink(tally), ...rest]} onTally={read.setData} onSaved={onSaved} />
  }
  return (
    <RecordFrame
      avatar={<ChannelAvatar url={row.avatarUrl} className="size-6" />}
      title={row.title}
      line={row.handle && !row.isSample ? `@${row.handle}` : null}
      hideLabel="Hide the channel"
      body={read.error ? <ErrorRow message={read.error} onRetry={read.retry} className="p-4" /> : <LoadingRow label="Reading the channel" />}
      footer={<RecordFooter kind="content-tracked-channel" defaults={["open", "open-on"]} label="More for this channel" actions={actions} />}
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
