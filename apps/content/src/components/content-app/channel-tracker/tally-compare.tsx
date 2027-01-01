import { useNavigate } from "@tanstack/react-router"
import { FolderOpenIcon } from "lucide-react"

import { ChannelRecord, channelLink } from "@/components/content-app/channel-tracker/channel-record"
import { CompareTallies } from "@/components/content-app/channel-tracker/compare-tallies"
import { dollarsText, totalDollars } from "@/components/content-app/channel-tracker/tally-parts"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { getTrackerErrorMessage, loadTallyView, type TallyView } from "@/lib/api/content-app/channel-tracker"
import type { ProjectRow } from "@/lib/api/social/projects"
import {
  averageViews,
  kindTotals,
  lengthWords,
  moneyByVideo,
  moneyTotals,
  postingPace,
  shortsOutOf100,
  type TallyWindow,
  usualLength,
  videosInWindow,
} from "@/lib/content-app/channel-tracker/tally"
import type { ToolSearch } from "@/lib/content-app/channel-tracker/tools-search"
import { useLoad } from "@/lib/hooks/use-load"
import { formatCount } from "@/lib/viral/creators"

function columnOf(tally: TallyView, since: TallyWindow | null) {
  const videos = videosInWindow(tally.videos, since)
  const totals = kindTotals(videos)
  return {
    tally,
    totals,
    pace: postingPace(tally.videos),
    dollars: moneyTotals(videos, moneyByVideo(tally.videos, tally.money), tally.money),
    longLength: usualLength(videos, "long"),
    share: shortsOutOf100(totals),
  }
}

/** Two to four channels side by side (`CompareTallies`). */
export function TallyCompare({ ids, search, projects, frame }: { ids: string[]; search: ToolSearch; projects: ProjectRow[]; frame: CrmFrame }) {
  const navigate = useNavigate()
  const read = useLoad(() => Promise.all(ids.map((id) => loadTallyView(id))), getTrackerErrorMessage, { keys: [ids.join(",")] })
  return (
    <CompareTallies
      count={ids.length}
      tallies={read.data}
      error={read.error}
      onRetry={read.retry}
      search={search}
      frame={frame}
      nameOf={(tally) => tally.title}
      columnOf={columnOf}
      lines={[
        { label: "Subscribers", value: ({ tally }) => formatCount(tally.subscribers) },
        { label: "Long videos", value: ({ totals }) => totals.long.videos.toLocaleString("en-US") },
        { label: "Shorts", value: ({ totals }) => totals.short.videos.toLocaleString("en-US") },
        { label: "Live streams", value: ({ totals }) => totals.stream.videos.toLocaleString("en-US") },
        { label: "Long views", value: ({ totals }) => formatCount(totals.long.views) },
        { label: "Shorts views", value: ({ totals }) => formatCount(totals.short.views) },
        { label: "Average long views", value: ({ totals }) => formatCount(averageViews(totals.long)) },
        { label: "Average Shorts views", value: ({ totals }) => formatCount(averageViews(totals.short)) },
        { label: "Shorts' views out of 100", value: ({ share }) => (share === null ? "-" : String(share)) },
        { label: "Long videos usually run", value: ({ longLength }) => (longLength === null ? "-" : lengthWords(longLength)) },
        { label: "Long videos a week", value: ({ pace }) => String(pace.long) },
        { label: "Shorts a week", value: ({ pace }) => String(pace.short) },
        { label: "Earned", value: ({ dollars }) => dollarsText(totalDollars(dollars)) },
      ]}
      note="The weekly pace counts the last 90 days, whatever the time dropdown says. Money uses each tally's own CPMs."
      describeError={getTrackerErrorMessage}
      renderRecord={(tally) => (
        <ChannelRecord
          key={tally.id}
          tally={tally}
          projects={projects}
          onTally={(next) => read.setData((now) => now?.map((each) => (each.id === next.id ? next : each)) ?? null)}
          actions={[
            {
              tick: "open",
              label: "Open tally",
              short: "Open",
              icon: FolderOpenIcon,
              primary: true,
              act: () => void navigate({ to: "/admin/projects", search: { tool: search.tool, tally: tally.id } }),
            },
            ...channelLink(tally),
          ]}
        />
      )}
    />
  )
}
