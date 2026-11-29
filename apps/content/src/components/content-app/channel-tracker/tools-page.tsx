import * as React from "react"
import { useNavigate } from "@tanstack/react-router"

import { useCrmFrame } from "@/components/crm/crm-frame"
import { TallyCompare } from "@/components/content-app/channel-tracker/tally-compare"
import { TallyList } from "@/components/content-app/channel-tracker/tally-list"
import { TallyScreen } from "@/components/content-app/channel-tracker/tally-screen"
import { RightCoverProvider } from "@/components/shared/notes/page-cover"
import { middleGutterClassName, ThreePanels } from "@/components/shared/three-panels"
import { getTrackerErrorMessage, loadTalliedChannels } from "@/lib/api/content-app/channel-tracker"
import type { ProjectRow } from "@/lib/api/social/projects"
import { comparedIds, readToolSearch, TOOL_LABELS, type ToolSearch } from "@/lib/content-app/channel-tracker/tools-search"
import { useLoad } from "@/lib/hooks/use-load"
import { PROJECTS_DASHBOARD_LAYOUT_KEY } from "@/lib/social/panel-keys"

/** Where the tool remembers its place in this browser: the tally open, its tab and its window. */
const TOOLS_PLACE_KEY = "content-tools-place"

/**
 * A tool of the Tools block on the Projects dashboard (`workspace/docs/tools.md`):
 * the dashboard's left panel, the tool in the middle, and the row picked on
 * the right. YT Channel Tracker is the one tool so far:
 *
 * - **The saved list** at `?tool=yt-channel`, a row per tally.
 * - **One tally** at `&tally=<id>`, with Videos, Months and Runs, and the
 *   channel's summary on the right.
 * - **Compare** at `&compare=<id>,<id>`, two to four tallies side by side.
 *
 * The widths are the Projects dashboard's own, so the panels do not jump as
 * the Tools block's row is picked.
 */
export function ToolsPage({
  search: given,
  projects,
  left,
  coverUrl,
}: {
  search: ToolSearch
  /** Every project, from the dashboard's own read, for filing a tally and the project dropdown. */
  projects: ProjectRow[]
  left: React.ReactNode
  coverUrl: string | null
}) {
  // Read again here: the router hands down the address's own keys beside the checked ones, so an old
  // `pane=summary` (the tab that moved to the right panel on 29 Nov 2026) would otherwise reach the tally.
  const search = readToolSearch(given) ?? { tool: given.tool }
  const view = search.compare ? "compare" : search.tally ? `tally:${search.tally}` : "list"
  const { place, frame, setRightSpot } = useCrmFrame<string>(view)
  const label = TOOL_LABELS[search.tool]
  const compared = comparedIds(search)

  const middle = search.compare ? (
    <TallyCompare key={search.compare} ids={compared} search={search} frame={frame} />
  ) : search.tally ? (
    <TallyScreen key={search.tally} id={search.tally} search={search} projects={projects} frame={frame} />
  ) : (
    <TallyList search={search} projects={projects} frame={frame} />
  )

  const recordLabel = place?.rightLabel ?? "Tally"
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <RightCoverProvider value={coverUrl}>
        <ThreePanels
          layoutKey={PROJECTS_DASHBOARD_LAYOUT_KEY}
          place={{ key: TOOLS_PLACE_KEY, search, ids: place?.ids ?? [], ready: place !== null, section: view }}
          showMiddleFor={`${view}|${place?.showMiddleFor ?? ""}`}
          showRightFor={place?.showRightFor}
          reopenInHeader
          left={{ label: "Projects", showLabel: "Show the Projects page", content: left }}
          middle={{
            label,
            content: (
              <div className={`@container flex h-full min-h-0 flex-col overflow-hidden bg-card [&_td[colspan]]:whitespace-normal ${middleGutterClassName}`}>
                {middle}
              </div>
            ),
          }}
          right={{
            label: recordLabel,
            showLabel: place?.rightShowLabel ?? `Show the ${recordLabel.toLowerCase()}`,
            content: <div ref={setRightSpot} className="flex h-full min-h-0 flex-col" />,
          }}
        />
      </RightCoverProvider>
    </div>
  )
}

/** "Tally this channel" from Research (Part 26): opens YT Channel Tracker with the channel filled in, filed under the project. */
export function useTallyThisChannel(projectId: string) {
  const navigate = useNavigate()
  return (channelId: string) => void navigate({ to: "/admin/projects", search: { tool: "yt-channel", fill: channelId, for: projectId } })
}

/**
 * Found videos' Channel column (Part 32; Tyler, 29 Nov 2026: "open the saved
 * tally if there is one"): each saved tally by its YouTube channel id, and
 * the way to open one in YT Channel Tracker. Nothing is tallied from here.
 */
export function useChannelTallies() {
  const navigate = useNavigate()
  const read = useLoad(loadTalliedChannels, getTrackerErrorMessage, { remember: "content-tallied-channels" })
  const byChannel = React.useMemo(() => new Map((read.data ?? []).map((one) => [one.channelId, one.id])), [read.data])
  const open = React.useCallback((tallyId: string) => void navigate({ to: "/admin/projects", search: { tool: "yt-channel", tally: tallyId } }), [navigate])
  return { byChannel, open }
}
