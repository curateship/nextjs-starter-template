import * as React from "react"

import { useCrmFrame } from "@/components/crm/crm-frame"
import { TallyCompare } from "@/components/content-app/channel-tracker/tally-compare"
import { TallyList } from "@/components/content-app/channel-tracker/tally-list"
import { TallyScreen } from "@/components/content-app/channel-tracker/tally-screen"
import { VideoPopupProvider } from "@/components/content-app/channel-tracker/video-player"
import { ResearchList } from "@/components/content-app/ig-research/research-list"
import { IgTallyCompare } from "@/components/content-app/ig-tracker/ig-tally-compare"
import { IgTallyList } from "@/components/content-app/ig-tracker/ig-tally-list"
import { IgTallyScreen } from "@/components/content-app/ig-tracker/ig-tally-screen"
import { RightCoverProvider } from "@/components/shared/notes/page-cover"
import { middleGutterClassName, ThreePanels } from "@/components/shared/three-panels"
import type { ProjectRow } from "@/lib/api/social/projects"
import { comparedIds, isAccountTool, readToolSearch, TOOL_LABELS, type ToolSearch } from "@/lib/content-app/channel-tracker/tools-search"
import { PROJECTS_DASHBOARD_LAYOUT_KEY } from "@/lib/social/panel-keys"

/** Where the tool remembers its place in this browser: the tally open, its tab and its window. */
const TOOLS_PLACE_KEY = "content-tools-place"

/**
 * A tool of the Research block on the Projects dashboard (`workspace/docs/tools.md`):
 * the dashboard's left panel, the tool in the middle, and the row picked on
 * the right. IG Research's list draws here too (`ig-research.md`); one
 * research project draws its own screen (`research-screen.tsx`). YT Channel
 * Tracker:
 *
 * - **The Projects table** at `?tool=yt-channel`, a row per project, and a
 *   project's channels at `&project=<id>`, a row per tally.
 * - **One tally** at `&tally=<id>`, with Videos, Months and Runs, and the
 *   channel's summary on the right.
 * - **Compare** at `&compare=<id>,<id>`, two to four tallies side by side.
 *
 * The widths are the Projects dashboard's own, so the panels do not jump as
 * the Research block's row is picked.
 */
export function ToolsPage({
  search: given,
  projects,
  left,
  coverUrl,
  gone = null,
}: {
  search: ToolSearch
  /** Every project, from the dashboard's own read, for filing a tally or a research project and the project dropdown. */
  projects: ProjectRow[]
  left: React.ReactNode
  coverUrl: string | null
  /** Why the research project in the address could not be opened; IG Research's list shows with it. */
  gone?: string | null
}) {
  // Read again here: the router hands down the address's own keys beside the checked ones, so an old
  // `pane=summary` (the tab that moved to the right panel on 29 Nov 2026) would otherwise reach the tally.
  const search = readToolSearch(given) ?? { tool: given.tool }
  // A tracker's Projects table and each project's tallies are sections of their own, so each opens its first row.
  const view = search.compare
    ? "compare"
    : search.tally
      ? `tally:${search.tally}`
      : search.tool !== "ig-research" && search.project
        ? `project:${search.project}${search.feed ? ":new" : ""}`
        : "list"
  const { place, frame, setRightSpot } = useCrmFrame<string>(view)
  const label = TOOL_LABELS[search.tool]
  const compared = comparedIds(search)

  const middle = search.tool === "ig-research" ? (
    <>
      {gone ? <p className="border-b px-6 py-2 text-xs text-muted-foreground">{gone}</p> : null}
      <ResearchList search={search} projects={projects} frame={frame} />
    </>
  ) : isAccountTool(search.tool) ? (
    // IG Account Tracker (`workspace/docs/ig-account-tracker.md`): its list, one tally, or Compare, as YT Channel Tracker's.
    search.compare ? (
      <IgTallyCompare key={search.compare} ids={compared} search={search} frame={frame} />
    ) : search.tally ? (
      <IgTallyScreen key={search.tally} id={search.tally} search={search} projects={projects} frame={frame} />
    ) : (
      // Keyed by the tool, so moving between IG's and TikTok's list never shows one network's accounts on the other.
      <IgTallyList key={search.tool} search={search} projects={projects} frame={frame} />
    )
  ) : search.compare ? (
    <TallyCompare key={search.compare} ids={compared} search={search} frame={frame} />
  ) : search.tally ? (
    <TallyScreen key={search.tally} id={search.tally} search={search} projects={projects} frame={frame} />
  ) : (
    <TallyList search={search} projects={projects} frame={frame} />
  )

  const recordLabel = place?.rightLabel ?? (search.tool === "ig-research" ? "Research" : view === "list" ? "Project" : "Tally")
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <RightCoverProvider value={coverUrl}>
        <VideoPopupProvider place={`${search.tool}|${view}|${search.pane ?? ""}`}>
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
        </VideoPopupProvider>
      </RightCoverProvider>
    </div>
  )
}
