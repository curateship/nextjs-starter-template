import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import { Loader2Icon, PlusIcon, UserRoundSearchIcon } from "lucide-react"

import { ProjectHeading } from "@/components/content-app/channel-tracker/project-heading"
import { useProjectReads } from "@/components/content-app/channel-tracker/project-reads"
import { SavedTallies, useFollowReads } from "@/components/content-app/channel-tracker/saved-tallies"
import { ChannelAvatar, CountCell, FigureCell, ProjectSelect, RatingBadge } from "@/components/content-app/channel-tracker/tally-parts"
import { trackerHeading, TrackerProjects } from "@/components/content-app/channel-tracker/tracker-projects"
import { TrackerWaiting } from "@/components/content-app/channel-tracker/tracker-waiting"
import { AccountRecord } from "@/components/content-app/ig-tracker/account-record"
import { NewPosts } from "@/components/content-app/ig-tracker/new-posts"
import { TIGHT_COLUMN } from "@/components/content-app/tight-column"
import { When } from "@/components/content-app/when"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { RecordFrame } from "@/components/crm/record-frame"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { NewRecordDropdown } from "@/components/shared/new-record-dropdown"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import type { ListColumn } from "@/components/shared/three-panel/records-list"
import { ErrorRow } from "@/components/ui/error-row"
import { Label } from "@/components/ui/label"
import { LoadingRow } from "@/components/ui/loading-row"
import { Textarea } from "@/components/ui/textarea"
import { getIgTrackerErrorMessage, loadIgTallies, loadIgTallyView, pinSavedIgTally, removeIgTallies, tallyIgAccounts } from "@/lib/api/content-app/ig-tracker"
import type { ProjectRow } from "@/lib/api/social/projects"
import { igProjectTally } from "@/lib/content-app/channel-tracker/project-sums"
import { networkOfTool, NO_PROJECT, type AccountTool, type ToolSearch } from "@/lib/content-app/channel-tracker/tools-search"
import {
  ACCOUNTS_AT_ONCE,
  averagePlays,
  daysAgoText,
  engagementPer100,
  igRatings,
  readAccounts,
  signedCount,
  TRACKER_WORDS,
  type IgRating,
  type IgTallyListRow,
  type TrackerNetwork,
} from "@/lib/content-app/ig-tracker/ig-tally"
import { isString, keptKey, useKept, useKeptOwner } from "@/lib/content-app/kept-in-browser"
import { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"
import { useRememberedChoice } from "@/lib/remembered-choice"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"
import { formatCount } from "@/lib/viral/creators"

type Column = "account" | "rating" | "followers" | "reel" | "carousel" | "photo" | "engagement" | "average" | "growth" | "posted" | "ran"
const COLUMNS: readonly Column[] = ["account", "rating", "followers", "engagement", "reel", "posted", "growth", "average", "carousel", "photo", "ran"]
const sortStartsOn = (column: Column) => (column === "account" ? "asc" : "desc")

/** Each network's saved list's read, kept between visits so coming back draws it at once. */
const LIST_READ: Record<TrackerNetwork, string> = { instagram: "content-ig-tallies", tiktok: "content-tiktok-tallies" }
const LIST_LOAD: Record<TrackerNetwork, () => Promise<IgTallyListRow[]>> = { instagram: () => loadIgTallies("instagram"), tiktok: () => loadIgTallies("tiktok") }

const daysSince = (iso: string | null) => (iso ? Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 86_400_000)) : null)

/**
 * The list's columns. Each is as wide as its figures and comes in at the width where every column showing fits
 * beside a name of 160px, measured on 1 Dec 2026. TikTok's posts are videos alone, with no Carousels or Photos.
 */
function columnsOf(network: TrackerNetwork, ratings: Map<string, IgRating>): ListColumn<IgTallyListRow, Column>[] {
  const figure = (key: Column, label: string, from: string, cell: (row: IgTallyListRow) => React.ReactNode): ListColumn<IgTallyListRow, Column> => ({
    key,
    label,
    className: cn(TIGHT_COLUMN, "hidden md:hidden", from),
    cellClassName: "tabular-nums",
    cell,
  })
  const posts = (kind: "reel" | "carousel" | "photo") => (row: IgTallyListRow) => row.totals[kind].posts.toLocaleString("en-US")
  return [
    // Engagement against the other accounts, 1 to 10 (Tyler, 1 Dec 2026: "Engagement rate").
    figure("rating", "Rating", "@lg:table-cell", (row) => <RatingBadge rating={ratings.get(row.id)} />),
    figure("followers", "Followers", "@xl:table-cell", (row) => <CountCell value={row.followers} />),
    figure("engagement", "Engagement", "@3xl:table-cell", (row) => <FigureCell text={engagementPer100(row.isSample ? null : row.engagement)} />),
    figure("reel", TRACKER_WORDS[network].kinds.reel, "@4xl:table-cell", posts("reel")),
    // Days since the newest post (Part 18).
    figure("posted", "Last posted", "@5xl:table-cell", (row) => <FigureCell text={daysAgoText(daysSince(row.lastPostAt))} />),
    // Followers gained since about a week ago (Part 20).
    figure("growth", "Followers this week", "@6xl:table-cell", (row) => <FigureCell text={row.followersWeek === null ? "-" : signedCount(row.followersWeek)} />),
    figure("average", "Avg views", "@[80rem]:table-cell", (row) => {
      const average = averagePlays(row.totals)
      return <CountCell value={row.isSample || average === null ? null : Math.round(average)} />
    }),
    ...(network === "instagram" ? [figure("carousel", "Carousels", "@[84rem]:table-cell", posts("carousel")), figure("photo", "Photos", "@[84rem]:table-cell", posts("photo"))] : []),
    figure("ran", "Last run", "@lg:table-cell", (row) => (row.reading ? "Reading now" : <When at={row.lastRunAt} never="Waiting to be read" />)),
  ]
}

/**
 * IG Account Tracker's saved tallies (`workspace/docs/ig-account-tracker.md`).
 * It opens on the Projects table (`TrackerProjects`, as YT Channel Tracker's;
 * Tyler, 2 Dec 2026: "do the same feature for IG account tracker"), and a
 * project opened there (`?project=<id>`, or `none`) lists its accounts
 * (`SavedTallies`): a row per account with its followers, Rating, engagement
 * and posts. Tally an account is the one primary button: a dropdown with the
 * accounts box, one or several (Part 15), and the project.
 */
export function IgTallyList({ search, projects, frame }: { search: ToolSearch; projects: ProjectRow[]; frame: CrmFrame }) {
  const navigate = useNavigate()
  const tool = search.tool as AccountTool
  const network = networkOfTool(tool)
  const read = useLoad(LIST_LOAD[network], getIgTrackerErrorMessage, { remember: LIST_READ[network] })
  const { data: tallies, setData: setTallies } = read
  const reload = async () => setTallies(await loadIgTallies(network))
  // Accounts reading, or pasted together and waiting their turn: the list and the Projects table follow them as they land.
  useFollowReads(Boolean(tallies?.some((row) => !row.isSample && (row.reading || !row.lastRunAt))), () => loadIgTallies(network), setTallies)
  const projectTallies = React.useMemo(() => tallies?.map(igProjectTally) ?? [], [tallies])
  const newTally = (
    <NewIgTally
      network={network}
      projects={projects}
      projectHere={search.project}
      onMade={(id) => void navigate({ to: "/admin/projects", search: { tool, tally: id } })}
      onAdded={() => void reload().catch((error: unknown) => showErrorToast(getIgTrackerErrorMessage(error)))}
    />
  )
  if (!tallies) {
    return (
      <TrackerWaiting
        frame={frame}
        noun="account"
        {...(search.project ? { tabs: <ProjectHeading search={search} /> } : { heading: trackerHeading(tool) })}
        error={read.error}
        onRetry={read.retry}
        words="Reading your accounts"
      />
    )
  }
  if (!search.project) return <TrackerProjects tool={tool} tallies={projectTallies} projects={projects} search={search} frame={frame} newTally={newTally} />
  return (
    <OpenProject
      key={`${tool}:${search.project}`}
      projects={projects}
      tallies={tallies}
      setTallies={setTallies}
      reload={reload}
      search={search}
      project={search.project}
      frame={frame}
      newTally={newTally}
    />
  )
}

/** One project's page: its Accounts tab or its New posts tab, and the reading of all its accounts, which both show. */
function OpenProject({
  projects,
  ...page
}: {
  projects: ProjectRow[]
  tallies: IgTallyListRow[]
  setTallies: React.Dispatch<React.SetStateAction<IgTallyListRow[] | null>>
  /** Reads the saved tallies again. */
  reload: () => Promise<unknown>
  search: ToolSearch
  project: string
  frame: CrmFrame
  newTally: React.ReactNode
}) {
  const navigate = useNavigate()
  const { tallies, search, project, frame, newTally, reload } = page
  const network = networkOfTool(search.tool as AccountTool)
  const projectId = project === NO_PROJECT ? null : project
  const [version, setVersion] = React.useState(0)
  const readAgain = () => {
    void reload().catch((error: unknown) => showErrorToast(getIgTrackerErrorMessage(error)))
    setVersion((count) => count + 1)
  }
  const reads = useProjectReads(search.tool, projectId, readAgain)
  // The heading sort holds as it was left, as YT Channel Tracker's does.
  const sorting = useRememberedTableSort<Column>("content-ig-tally-list", COLUMNS, { sort: "ran", direction: "desc" }, sortStartsOn)
  // Rated against every account on the list, whatever the search or project shows.
  const ratings = React.useMemo(() => igRatings(tallies), [tallies])
  if (search.feed === "new") {
    return <NewPosts search={search} projectId={projectId} projects={projects} frame={frame} reads={reads} version={version} newTally={newTally} onFiled={readAgain} />
  }
  const engagement = (row: IgTallyListRow) => ratings.get(row.id)?.engagement ?? -1
  const words = TRACKER_WORDS[network]
  return (
    <SavedTallies<IgTallyListRow, Column>
      {...page}
      name={network === "tiktok" ? "content-tiktok-tally-list" : "content-ig-tally-list"}
      icon={UserRoundSearchIcon}
      reads={reads}
      nameOf={(row) => row.name}
      searched={(row) => `${row.name} ${row.handle}`}
      sorting={sorting}
      startsOn="ran"
      sortBy={{
        account: (row) => row.name.toLowerCase(),
        rating: engagement,
        engagement,
        followers: (row) => row.followers ?? -1,
        reel: (row) => row.totals.reel.posts,
        carousel: (row) => row.totals.carousel.posts,
        photo: (row) => row.totals.photo.posts,
        average: (row) => averagePlays(row.totals) ?? -1,
        growth: (row) => row.followersWeek ?? Number.NEGATIVE_INFINITY,
        posted: (row) => (row.lastPostAt ? Date.parse(row.lastPostAt) : 0),
        ran: (row) => (row.lastRunAt ? Date.parse(row.lastRunAt) : 0),
      }}
      main={{
        key: "account",
        label: "Account",
        cell: (row) => ({
          lead: <ChannelAvatar url={row.avatarUrl} className="size-8 shrink-0" />,
          line: <AccountLine row={row} rating={ratings.get(row.id)} />,
        }),
      }}
      columns={columnsOf(network, ratings)}
      empty={
        network === "tiktok"
          ? "No accounts in this project yet. Paste a TikTok account into Tally an account to count its videos."
          : "No accounts in this project yet. Paste an Instagram account into Tally an account to count its reels, carousels and photos."
      }
      deleteWords={`Every run and every post read goes too. The account on ${words.app} is not touched, and it can be tallied again any time.`}
      pin={pinSavedIgTally}
      remove={removeIgTallies}
      describeError={getIgTrackerErrorMessage}
      renderRecord={(row, actions) => (
        <SavedAccountPanel
          key={row.id}
          row={row}
          rating={ratings.get(row.id)}
          projects={projects}
          actions={actions}
          onSaved={reload}
          onOpenPost={(code) => void navigate({ to: "/admin/projects", search: { tool: search.tool, tally: row.id, open: code } })}
        />
      )}
    />
  )
}

/** Under an account's name: its Rating and followers on a phone, where no column shows, and its @handle wider. */
function AccountLine({ row, rating }: { row: IgTallyListRow; rating: IgRating | undefined }) {
  // The sample, or an account with no Rating yet, says what it is rather than "Rating None" (polish batch 10).
  const lead = row.isSample ? "Sample" : rating ? `Rating ${rating.rating}` : null
  return (
    <>
      <span className="@lg:hidden">{[lead, row.followers === null ? null : `${formatCount(row.followers)} followers`].filter(Boolean).join(" · ") || `@${row.handle}`}</span>
      <span className="hidden @lg:inline">{row.isSample ? "Sample" : `@${row.handle}`}</span>
    </>
  )
}

/** One saved account on the right: the panel its tally opens with, over every post, read again when a run lands. Its name and Open tally show at once. */
function SavedAccountPanel({
  row,
  actions,
  ...record
}: {
  row: IgTallyListRow
  rating: IgRating | undefined
  projects: ProjectRow[]
  actions: RecordAction[]
  onSaved: () => Promise<unknown>
  onOpenPost: (code: string) => void
}) {
  const read = useLoad(() => loadIgTallyView(row.id), getIgTrackerErrorMessage, { keys: [row.id, row.lastRunAt, row.reading] })
  if (read.data) return <AccountRecord tally={read.data} actions={actions} onTally={read.setData} {...record} />
  return (
    <RecordFrame
      avatar={<ChannelAvatar url={row.avatarUrl} className="size-6" />}
      title={row.name}
      line={row.isSample ? null : `@${row.handle}`}
      hideLabel="Hide the account"
      body={read.error ? <ErrorRow message={read.error} onRetry={read.retry} className="p-4" /> : <LoadingRow label="Reading the account" />}
      footer={<RecordFooter kind="content-tracked-account" defaults={["open", "open-on"]} label="More for this account" actions={actions} />}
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
