import { useNavigate } from "@tanstack/react-router"
import { FolderOpenIcon } from "lucide-react"

import { type CompareLine, CompareTallies } from "@/components/content-app/channel-tracker/compare-tallies"
import { AccountRecord } from "@/components/content-app/ig-tracker/account-record"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { getIgTrackerErrorMessage, loadIgTallyView } from "@/lib/api/content-app/ig-tracker"
import type { ProjectRow } from "@/lib/api/social/projects"
import { type TallyWindow, videosInWindow } from "@/lib/content-app/channel-tracker/tally"
import type { ToolSearch } from "@/lib/content-app/channel-tracker/tools-search"
import {
  accountEngagement,
  daysAgoText,
  engagementPer100,
  followerChange,
  igKindTotals,
  type IgTallyView,
  partnerships,
  postingGaps,
  postsAWeek,
  signedCount,
} from "@/lib/content-app/ig-tracker/ig-tally"
import { useLoad } from "@/lib/hooks/use-load"
import { formatCount } from "@/lib/viral/creators"

function columnOf(tally: IgTallyView, since: TallyWindow | null) {
  const posts = videosInWindow(tally.posts, since)
  return { tally, posts, totals: igKindTotals(posts), change: followerChange(tally.runs), gaps: postingGaps(posts), found: partnerships(posts) }
}
type Line = CompareLine<ReturnType<typeof columnOf>>

/** Two to four accounts side by side (`CompareTallies`). */
export function IgTallyCompare({ ids, search, projects, frame }: { ids: string[]; search: ToolSearch; projects: ProjectRow[]; frame: CrmFrame }) {
  const navigate = useNavigate()
  const read = useLoad(() => Promise.all(ids.map((id) => loadIgTallyView(id))), getIgTrackerErrorMessage, { keys: [ids.join(",")] })
  // Every one compared is one tracker's.
  const tiktok = search.tool === "tiktok-account"
  const one = tiktok ? "Video" : "Reel"
  const openTally = (id: string, post?: string) => void navigate({ to: "/admin/projects", search: { tool: search.tool, tally: id, ...(post ? { open: post } : {}) } })
  const lines: Line[] = [
    { label: "Followers", value: ({ tally }) => formatCount(tally.followers) },
    { label: "Followers this week", value: ({ change }) => (change ? signedCount(change.change) : "-") },
    { label: "Engagement", value: ({ tally, posts }) => engagementPer100(accountEngagement(posts, { network: tally.network, followers: tally.followers })) },
    { label: `${one}s`, value: ({ totals }) => totals.reel.posts.toLocaleString("en-US") },
    ...(tiktok
      ? []
      : [
          { label: "Carousels", value: ({ totals }) => totals.carousel.posts.toLocaleString("en-US") } satisfies Line,
          { label: "Photos", value: ({ totals }) => totals.photo.posts.toLocaleString("en-US") } satisfies Line,
        ]),
    { label: `${one} views`, value: ({ totals }) => formatCount(totals.reel.plays) },
    { label: `Average ${one.toLowerCase()} views`, value: ({ totals }) => formatCount(totals.reel.posts ? Math.round(totals.reel.plays / totals.reel.posts) : null) },
    { label: `${one}s a week`, value: ({ tally }) => String(postsAWeek(tally.posts, "reel")) },
    { label: "Last posted", value: ({ gaps }) => daysAgoText(gaps.sinceLast) },
    ...(tiktok ? [] : [{ label: "Paid partnerships", value: ({ found }) => found.paid.toLocaleString("en-US") } satisfies Line]),
  ]
  return (
    <CompareTallies
      count={ids.length}
      tallies={read.data}
      error={read.error}
      onRetry={read.retry}
      search={search}
      frame={frame}
      nameOf={(tally) => tally.name}
      columnOf={columnOf}
      lines={lines}
      note={`${one}s a week counts the last 90 days, and Followers this week the runs, whatever the time dropdown says.`}
      describeError={getIgTrackerErrorMessage}
      renderRecord={(tally) => (
        <AccountRecord
          key={tally.id}
          tally={tally}
          projects={projects}
          onTally={(next) => read.setData((now) => now?.map((each) => (each.id === next.id ? next : each)) ?? null)}
          onOpenPost={(code) => openTally(tally.id, code)}
          actions={[{ tick: "open", label: "Open tally", short: "Open", icon: FolderOpenIcon, primary: true, act: () => openTally(tally.id) }]}
        />
      )}
    />
  )
}
