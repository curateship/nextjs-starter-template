import * as React from "react"
import { LoadingRow } from "@/components/ui/loading-row"
import { listTimeText } from "@/lib/content-app/list-time"
import { keptKey, useKept, useKeptOwner } from "@/lib/content-app/kept-in-browser"
import { useNavigate } from "@tanstack/react-router"

import { WidgetCard, WidgetMenuOptions } from "@/components/shared/widgets/widget-card"
import { WidgetGrid } from "@/components/shared/widgets/widget-grid"
import { WidgetMenu } from "@/components/shared/widgets/widget-menus"
import type { ProjectsDashboardData } from "@/components/social/projects-dashboard/projects-dashboard"
import { STATUS_DOT } from "@/components/shared/status-label"
import { accountTone } from "@/components/social/accounts/account-status-badge"
import { ErrorRow } from "@/components/ui/error-row"
import { Label } from "@/components/ui/label"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { WidgetLayout } from "@/lib/admin-dashboard/overview-widgets"
import { getPartsErrorMessage, loadContentWidgets, type RunWaitReason } from "@/lib/api/content-app/projects"
import { getProjectsDashboardErrorMessage, loadPostsNeedingYou, loadResults, type ResultsDays } from "@/lib/api/social/projects-dashboard"
import { storageLine } from "@/lib/archive/items"
import { DRAFT_ICONS, DRAFT_KIND_LABELS } from "@/components/content-app/content-layout"
import { SmallDraftPicture } from "@/components/content-app/small-draft-picture"
import { plural } from "@/lib/format/plural"
import { useLoad } from "@/lib/hooks/use-load"
import { ACCOUNT_STATUSES, ACCOUNT_STATUS_LABELS, UNKNOWN_STATUS_LABEL } from "@/lib/social/account-status"
import { isNetwork, NETWORK_NAMES, type Network } from "@/lib/social/networks"
import { findProjectsWidget, PROJECTS_WIDGET_OFFER, type ProjectsWidgetId } from "@/lib/social/projects-dashboard-page"
import { cn } from "@/lib/utils"
import { ProjectPictureTile } from "@/components/content-app/record-picture"
import { CONTENT_STATUS_LABELS } from "@/lib/video/project-videos"
import { STATUS_DOT_COLOURS } from "@/lib/video/status-chip-colours"

/**
 * The Projects dashboard's Overview (Tyler, 12 Nov 2026): the person's own
 * widgets in the shell's grid, straight on the dashboard beside the left
 * page, each in the shell's widget card with its ⋮. Tyler's picks: Posts
 * that need you, Messages waiting, Accounts by status, Bans in the last 30
 * days and Project storage. Each row opens where the work is, across every
 * project.
 */
export function ProjectsOverview({
  data,
  layout,
  onChange,
}: {
  data: ProjectsDashboardData
  layout: WidgetLayout
  onChange: (layout: WidgetLayout) => void
}) {
  const shown = new Set([...layout.top.spots, ...(layout.bottom.columns ? layout.bottom.spots : [])])
  // Read only while Posts that need you is on Overview: one count per network per project.
  const needsPosts = shown.has("posts-need-you")
  const posts = useLoad(
    () => (needsPosts ? loadPostsNeedingYou() : Promise.resolve(null)),
    getProjectsDashboardErrorMessage,
    { keys: [needsPosts], remember: "promo-projects-posts-need-you" }
  )
  // Read only while Found today, Drafts in progress or Runs waiting on you is on Overview.
  const needsContent = shown.has("found-today") || shown.has("videos-in-progress") || shown.has("runs-waiting")
  const content = useLoad(
    () => (needsContent ? loadContentWidgets() : Promise.resolve(null)),
    getPartsErrorMessage,
    { keys: [needsContent], remember: "content-overview-widgets" }
  )

  const draw = (id: ProjectsWidgetId) => {
    switch (id) {
      case "found-today":
        return <FoundTodayWidget read={content} />
      case "videos-in-progress":
        return <DraftsWidget read={content} />
      case "runs-waiting":
        return <RunsWaitingWidget read={content} />
      case "posts-need-you":
        return <PostsWidget read={posts} />
      case "messages-waiting":
        return <MessagesWidget data={data} />
      case "accounts-by-status":
        return <AccountsWidget data={data} />
      case "bans":
        return <BansWidget data={data} />
      case "archive-room":
        return <ArchiveWidget data={data} />
      case "results":
        return <ResultsWidget />
    }
  }

  return (
    <WidgetGrid
      offer={PROJECTS_WIDGET_OFFER}
      layout={layout}
      onChange={onChange}
      drawWidget={(id) => {
        const widget = findProjectsWidget(id)
        if (!widget) return null
        const Icon = widget.icon
        return (
          <WidgetCard title={widget.label} icon={<Icon />} menu={<WidgetMenu title={widget.label} />}>
            {draw(widget.id)}
          </WidgetCard>
        )
      }}
    />
  )
}


/** A widget's list that scrolls inside its card. */
function Scroll({ children }: { children: React.ReactNode }) {
  return (
    <ScrollArea className="min-h-0 flex-1">
      <div className="grid p-1.5">{children}</div>
    </ScrollArea>
  )
}

/** The widget's one line when there is nothing to show. */
function Quiet({ children }: { children: React.ReactNode }) {
  return <p className="p-3 text-sm text-muted-foreground">{children}</p>
}

/**
 * A row that opens where its work is, with its figure in a pill. A row that
 * names a project has the project's picture first
 * (`project-and-flow-pictures.md`).
 */
function Row({
  title,
  line,
  value,
  project,
  lead,
  onPress,
}: {
  title: string
  line?: React.ReactNode
  value?: string
  /** The project the row names, whose picture comes first. */
  project?: { id: string; name: string } | null
  /** Drawn first in place of the project's picture: the row's own, such as a draft's. */
  lead?: React.ReactNode
  onPress: () => void
}) {
  return (
    <button
      type="button"
      className="flex w-full min-w-0 items-center gap-2 rounded-md px-1.5 py-1.5 text-left text-sm hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      onClick={onPress}
    >
      {lead ?? (project ? <ProjectPictureTile projectId={project.id} name={project.name} size="sm" /> : null)}
      <span className="grid min-w-0 flex-1">
        <span className="truncate">{title}</span>
        {line ? <span className="truncate text-xs text-muted-foreground">{line}</span> : null}
      </span>
      {value ? (
        <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-xs text-muted-foreground tabular-nums">{value}</span>
      ) : null}
    </button>
  )
}

type ContentRead = { data: Awaited<ReturnType<typeof loadContentWidgets>> | null; error: string | null; retry: () => void }

/** Found today: each project's videos Research found in the last day, opening its Found videos. */
function FoundTodayWidget({ read }: { read: ContentRead }) {
  const navigate = useNavigate()
  if (read.error) return <ErrorRow message={read.error} onRetry={read.retry} className="p-3" />
  if (!read.data) return <LoadingRow label="Reading this widget" />
  const rows = read.data.found
  if (!rows.length) return <Quiet>IG Keyword Tracker found nothing new today.</Quiet>
  return (
    <Scroll>
      {rows.map((row) => (
        <Row
          key={row.projectId}
          title={row.projectName}
          project={{ id: row.projectId, name: row.projectName }}
          line={row.fresh ? `${row.fresh.toLocaleString()} ${plural(row.fresh, "new find")}` : null}
          value={`${row.found.toLocaleString()} found`}
          // The research project in IG Research, in the Research block (`ig-research.md`).
          onPress={() => void navigate({ to: "/admin/projects", search: { tool: "ig-research", research: row.projectId } })}
        />
      ))}
    </Scroll>
  )
}

/**
 * Drafts in progress: the videos, carousels and thumbnails still drafts, last
 * edited first, each opening its editor. Its id stays `videos-in-progress`, so a layout saved
 * before carousels joined keeps it where it was.
 */
function DraftsWidget({ read }: { read: ContentRead }) {
  const navigate = useNavigate()
  if (read.error) return <ErrorRow message={read.error} onRetry={read.retry} className="p-3" />
  if (!read.data) return <LoadingRow label="Reading this widget" />
  const rows = read.data.drafts
  if (!rows.length) return <Quiet>No video, carousel or thumbnail is being made.</Quiet>
  return (
    <Scroll>
      {rows.map((row) => (
        <Row
          key={`${row.kind}:${row.id}`}
          title={row.name}
          line={
            <>
              <span aria-hidden className={cn("mr-1.5 inline-block size-1.5 rounded-full align-middle", STATUS_DOT_COLOURS[row.status])} />
              {`${CONTENT_STATUS_LABELS[row.status]} · ${DRAFT_KIND_LABELS[row.kind]} · ${row.projectName}`}
            </>
          }
          // The draft's own picture, as its card on the project's Content shows it; its line names the project.
          lead={<SmallDraftPicture id={row.id} picture={row.picture} width={48} icon={DRAFT_ICONS[row.kind]} />}
          value={listTimeText(row.updatedAt)}
          onPress={() =>
            void (row.kind === "carousel"
              ? navigate({ to: "/admin/video-carousels/$projectId", params: { projectId: row.projectId }, search: { carousel: row.id } })
              : row.kind === "thumbnail"
                ? navigate({ to: "/admin/thumbnails/$projectId", params: { projectId: row.projectId }, search: { thumbnail: row.id } })
                : navigate({ to: "/admin/video-editor/$projectId", params: { projectId: row.projectId }, search: { video: row.id } }))
          }
        />
      ))}
    </Scroll>
  )
}

/** What Runs waiting on you says a run waits for. */
const RUN_WAIT_WORDS: Record<RunWaitReason, string> = {
  ok: "Waits for your OK",
  input: "Needs something from you",
  save: "Ready to save",
  failed: "Failed",
}

/**
 * Runs waiting on you: the Flow runs stopped at Wait for my OK, at a price's
 * OK, at a step's boxes, at Save, or at a failed step, last changed first
 * (Tyler, 28 Nov 2026: "Runs waiting on you"). Each opens the run's steps, on
 * its project's Flow tab, or on the Flow row for a run with no project.
 */
function RunsWaitingWidget({ read }: { read: ContentRead }) {
  const navigate = useNavigate()
  if (read.error) return <ErrorRow message={read.error} onRetry={read.retry} className="p-3" />
  if (!read.data) return <LoadingRow label="Reading this widget" />
  const rows = read.data.runs
  if (!rows.length) return <Quiet>No run is waiting on you.</Quiet>
  return (
    <Scroll>
      {rows.map((row) => (
        <Row
          key={row.runId}
          title={row.name}
          line={[row.stepTitle ? `${RUN_WAIT_WORDS[row.reason]} at ${row.stepTitle}` : RUN_WAIT_WORDS[row.reason], row.projectName]
            .filter(Boolean)
            .join(" · ")}
          project={row.projectId && row.projectName ? { id: row.projectId, name: row.projectName } : null}
          value={listTimeText(row.updatedAt)}
          onPress={() =>
            void (row.projectId
              ? navigate({ to: "/admin/projects/$projectId", params: { projectId: row.projectId }, search: { pane: "flow", run: row.runId } })
              : navigate({ to: "/admin/projects", search: { section: "flow", tab: "runs", run: row.runId } }))
          }
        />
      ))}
    </Scroll>
  )
}

/** Posts that need you: failed posts and unsent drafts, one row per project and network, opening that network on the project's page. */
function PostsWidget({
  read,
}: {
  read: { data: Awaited<ReturnType<typeof loadPostsNeedingYou>> | null; error: string | null; retry: () => void }
}) {
  const navigate = useNavigate()
  if (read.error) return <ErrorRow message={read.error} onRetry={read.retry} className="p-3" />
  if (!read.data) return <LoadingRow label="Reading this widget" />
  const rows = read.data
  if (!rows.length) return <Quiet>No failed posts or drafts waiting.</Quiet>
  return (
    <Scroll>
      {rows.map((row) => (
        <Row
          key={`${row.projectId}-${row.network}`}
          title={row.projectName}
          project={{ id: row.projectId, name: row.projectName }}
          line={NETWORK_NAMES[row.network]}
          value={`${row.count} ${plural(row.count, "needs", "need")} you`}
          onPress={() =>
            void navigate({ to: "/admin/projects/$projectId", params: { projectId: row.projectId }, search: { network: row.network } })
          }
        />
      ))}
    </Scroll>
  )
}

/** Messages waiting: conversations no answer has gone to, newest first, each opening in Messages. */
function MessagesWidget({ data }: { data: ProjectsDashboardData }) {
  const navigate = useNavigate()
  const rows = data.messages
    .filter((row) => row.status === "open")
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
  if (!rows.length) return <Quiet>No messages waiting for you.</Quiet>
  return (
    <Scroll>
      {rows.map((row) => (
        <Row
          key={row.id}
          title={row.thread}
          line={`${isNetwork(row.platform) ? NETWORK_NAMES[row.platform] : row.platform} · ${row.lines[row.lines.length - 1]?.text ?? ""}`}
          value={listTimeText(row.updatedAt)}
          onPress={() => void navigate({ to: "/admin/projects", search: { section: "messages", open: row.id } })}
        />
      ))}
    </Scroll>
  )
}

/** Accounts by status: how many accounts in use are in each, each row opening Accounts filtered to it. */
function AccountsWidget({ data }: { data: ProjectsDashboardData }) {
  const navigate = useNavigate()
  const accounts = data.accounts.accounts.filter((row) => !row.retiredAt)
  const unknown = accounts.filter((row) => !row.status.status).length
  // An account whose status cannot be told yet gets its own last row, so the rows add up to every account in use.
  const counts = [
    ...ACCOUNT_STATUSES.map((status) => ({ status, label: ACCOUNT_STATUS_LABELS[status], count: accounts.filter((row) => row.status.status === status).length })),
    ...(unknown ? [{ status: "unknown" as const, label: UNKNOWN_STATUS_LABEL, count: unknown }] : []),
  ]
  const most = Math.max(1, ...counts.map((row) => row.count))
  if (!accounts.length) return <Quiet>No accounts in use.</Quiet>
  return (
    <Scroll>
      {counts.map(({ status, label, count }) => (
        <button
          key={status}
          type="button"
          className="grid w-full grid-cols-[6.5rem_minmax(0,1fr)_2rem] items-center gap-2 rounded-md px-1.5 py-1.5 text-left text-sm hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          onClick={() =>
            void navigate({ to: "/admin/projects", search: { section: "accounts", status } })
          }
        >
          <span className="truncate">{label}</span>
          <span className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
            <span className={cn("block h-full rounded-full", STATUS_DOT[accountTone(status)])} style={{ width: `${(count / most) * 100}%` }} />
          </span>
          <span className="text-right text-muted-foreground tabular-nums">{count}</span>
        </button>
      ))}
    </Scroll>
  )
}

/** Bans in the last 30 days: each project's counted bans, opening the Bans dashboard filtered as its red mark does. */
function BansWidget({ data }: { data: ProjectsDashboardData }) {
  const navigate = useNavigate()
  const rows = [...data.projects].sort((a, b) => b.bannedRecently - a.bannedRecently)
  if (!rows.length) return <Quiet>No projects yet.</Quiet>
  return (
    <Scroll>
      {rows.map((project) => (
        <Row
          key={project.id}
          title={project.name}
          project={project}
          line={project.bannedRecently ? `${project.bannedRecently} ${plural(project.bannedRecently, "account", "accounts")} banned` : "No bans"}
          value={project.bannedRecently.toLocaleString()}
          onPress={() => void navigate({ to: "/admin/anti-detect", search: { section: "bans", project: project.id, since: 30 } })}
        />
      ))}
    </Scroll>
  )
}

/**
 * Project storage (Tyler, 16 Dec 2026: "Project storage", once "Archive
 * room"): each project's whole size and what it costs a month, footage,
 * exports and uploads together, biggest first, opening the project's Content.
 */
function ArchiveWidget({ data }: { data: ProjectsDashboardData }) {
  const navigate = useNavigate()
  const rows = data.archive
  if (!rows.length) return <Quiet>No projects yet.</Quiet>
  return (
    <Scroll>
      {rows.map((project) => (
        <Row
          key={project.id}
          title={project.name}
          project={project}
          // Tyler's rule of 4 Nov 2026, "Size and dollars a month": "12.4 GB, about $0.19 a month".
          line={storageLine(project.bytes)}
          onPress={() => void navigate({ to: "/admin/projects/$projectId", params: { projectId: project.id }, search: {} })}
        />
      ))}
    </Scroll>
  )
}

const isResultsDays = (value: unknown): value is ResultsDays => value === 7 || value === 30

const PERIOD_LABELS: Record<ResultsDays, string> = { 7: "Last 7 days", 30: "Last 30 days" }

/** What each network calls a like: upvotes on Reddit, claps on Medium, reactions on LinkedIn. */
const LIKE_WORDS: Record<Network, [string, string]> = {
  reddit: ["upvote", "upvotes"],
  medium: ["clap", "claps"],
  x: ["like", "likes"],
  linkedin: ["reaction", "reactions"],
  instagram: ["like", "likes"],
  tiktok: ["like", "likes"],
  threads: ["like", "likes"],
  youtube: ["like", "likes"],
}

/**
 * Results: what went out on each project and network in the last 7 or 30
 * days (the ⋮ picks which), with its views, likes and replies as each
 * network's last daily read counted them, opening that network on the project's page. Per
 * project and network, never per keyword or account.
 */
function ResultsWidget() {
  const navigate = useNavigate()
  // The period picked is kept per person (coming-back.md).
  const [days, setDays] = useKept<ResultsDays>(keptKey("results-days", useKeptOwner()), 7, isResultsDays)
  const read = useLoad(() => loadResults(days), getProjectsDashboardErrorMessage, {
    keys: [days],
    remember: `promo-projects-results-${days}`,
  })
  const menu = (
    <WidgetMenuOptions>
      <div className="grid gap-2 p-3">
        <Label htmlFor="promo-results-period">Period</Label>
        <Select value={String(days)} onValueChange={(value) => setDays(Number(value) as ResultsDays)}>
          <SelectTrigger id="promo-results-period" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {([7, 30] as const).map((each) => (
              <SelectItem key={each} value={String(each)}>
                {PERIOD_LABELS[each]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </WidgetMenuOptions>
  )
  if (read.error) return <>{menu}<ErrorRow message={read.error} onRetry={read.retry} className="p-3" /></>
  if (!read.data) return <>{menu}<LoadingRow label="Reading this widget" /></>
  const rows = read.data
  if (!rows.length) return <>{menu}<Quiet>Nothing went out in the {PERIOD_LABELS[days].toLowerCase()}.</Quiet></>
  return (
    <>
      {menu}
      <Scroll>
        {rows.map((row) => {
          const [one, many] = LIKE_WORDS[row.network]
          return (
            <Row
              key={`${row.projectId}-${row.network}`}
              title={row.projectName}
              project={{ id: row.projectId, name: row.projectName }}
              line={[
                NETWORK_NAMES[row.network],
                // Views first where the network reads them (Features task Part 2); Reddit and LinkedIn have none.
                row.views === null ? null : `${row.views.toLocaleString()} ${plural(row.views, "view", "views")}`,
                `${row.likes.toLocaleString()} ${plural(row.likes, one, many)}`,
                `${row.replies.toLocaleString()} ${plural(row.replies, "reply", "replies")}`,
              ]
                .filter(Boolean)
                .join(" · ")}
              value={`${row.sent} sent`}
              onPress={() =>
                void navigate({ to: "/admin/projects/$projectId", params: { projectId: row.projectId }, search: { network: row.network } })
              }
            />
          )
        })}
      </Scroll>
    </>
  )
}
