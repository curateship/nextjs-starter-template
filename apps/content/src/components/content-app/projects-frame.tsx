import type * as React from "react"

import type { useCrmFrame } from "@/components/crm/crm-frame"
import { RightCoverProvider } from "@/components/shared/notes/page-cover"
import { middleGutterClassName, ThreePanels } from "@/components/shared/three-panels"
import { panelLayoutKey } from "@/lib/layout/panel-layout"
import { cn } from "@/lib/utils"

/**
 * The three panels of every page that opens from the Projects dashboard's left
 * panel: its own lists, an editor's, a tracker's and one research project's.
 * The left panel is handed in already drawn (`useProjectsLeft`), because a
 * project's page shows the same one in another frame. The widths are the ones
 * every dashboard shares, so nothing jumps as a row is picked.
 */
export function ProjectsFrame({
  crm: { place, setRightSpot },
  left,
  coverUrl,
  placeKey,
  search,
  section,
  label,
  recordLabel,
  overview = false,
  children,
}: {
  crm: Pick<ReturnType<typeof useCrmFrame<string>>, "place" | "setRightSpot">
  left: React.ReactNode
  /** The left page's cover, which carries on behind the record on the right. */
  coverUrl: string | null
  /** Where the page remembers its row, filters and open record. */
  placeKey: string
  search: Record<string, unknown>
  /** The list showing. A new one comes to the front on a phone. */
  section: string
  /** What the list is called on a phone. */
  label: string
  /** What the open record is called until its list has said. */
  recordLabel: string
  /** Widgets straight on the page, taking the right panel's room too. */
  overview?: boolean
  children: React.ReactNode
}) {
  const named = place?.rightLabel ?? recordLabel
  // A list can draw straight on the page with no record beside it, as a flow's builder does.
  const bare = overview || (place?.bare ?? false)
  const hasRight = !overview && (place?.hasRight ?? true)
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <RightCoverProvider value={coverUrl}>
        <ThreePanels
          layoutKey={hasRight ? panelLayoutKey.dashboards : panelLayoutKey.dashboardsOverview}
          // Ready once the list showing has said which records it shows.
          place={{ key: placeKey, search, ids: place?.ids ?? [], ready: overview || place !== null, section }}
          showMiddleFor={`${section}|${place?.showMiddleFor ?? ""}`}
          showRightFor={place?.showRightFor}
          reopenInHeader={!overview}
          left={{ label: "Menu", showLabel: "Show the menu", content: left }}
          middle={{
            label,
            bare,
            content: (
              // The container its tables measure, so their columns drop out as the middle narrows.
              // A list's empty line wraps, so a phone never scrolls sideways to read it.
              <div
                className={cn(
                  "@container flex h-full min-h-0 flex-col overflow-hidden [&_td[colspan]]:whitespace-normal",
                  !bare && "bg-card",
                  !overview && middleGutterClassName
                )}
              >
                {children}
              </div>
            ),
          }}
          right={
            hasRight
              ? {
                  label: named,
                  showLabel: place?.rightShowLabel ?? `Show the ${named.toLowerCase()}`,
                  content: <div ref={setRightSpot} className="flex h-full min-h-0 flex-col" />,
                }
              : undefined
          }
        />
      </RightCoverProvider>
    </div>
  )
}
