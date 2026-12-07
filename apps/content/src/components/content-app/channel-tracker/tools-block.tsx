import * as React from "react"
import { useRowPlace } from "@/components/content-app/row-places"
import { useNavigate } from "@tanstack/react-router"
import { TelescopeIcon } from "lucide-react"

import { blockView } from "@/components/shared/notes/block-card"
import { DashboardsRows } from "@/components/shared/notes/dashboards-rows"
import { blockNode, type AppBlock } from "@/components/shared/notes/note-block-nodes"
import { TOOL_LABELS, TOOLS, type ToolKey } from "@/lib/content-app/channel-tracker/tools-search"
import { WRAP_ROW_NAMES } from "@/lib/content-app/wrap-row-names"
import { TOOLS_BLOCK_NODE } from "@/lib/social/projects-dashboard-page"

/**
 * The Research block on the Projects dashboard's left page
 * (`workspace/docs/tools.md`; Tyler, 28 Nov 2026: "Create a new block called
 * "Tools" what this block does is that it has various mini tools", renamed on
 * 3 Dec 2026: "the other renamed to "Research""). A row per tool, YT Channel
 * Tracker the first, each opening the tool in the middle and right of the
 * Projects dashboard. It sits under the Editors block and stays while a
 * project is open, as the left panel does. Its ⋮ moves it, and Delete block
 * hides it; "/" puts it back.
 *
 * It draws what the page hands down through `ToolsBlockProvider`: the tool
 * showing, whose row is picked.
 */

const ToolsBlockContext = React.createContext<{ showing: ToolKey | null } | null>(null)

export const ToolsBlockProvider = ToolsBlockContext.Provider

function ToolsRows() {
  const tools = React.useContext(ToolsBlockContext)
  const navigate = useNavigate()
  const rowPlace = useRowPlace()
  const open = (tool: ToolKey) => void navigate({ to: "/admin/projects", search: { tool } })
  if (!tools) return <p className="p-3 text-xs text-muted-foreground">This block shows on the Projects dashboard.</p>
  return (
    // A tool's name wraps to a second line rather than being cut: "YT Channel T…" and "IG Account Tr…" in the
    // narrowest left panel at 1440 (polish batch 10).
    <div className={WRAP_ROW_NAMES}>
      <DashboardsRows
        current={tools.showing ?? ""}
        // It reopens the tally or research it had open when it was left (coming-back.md).
        onPick={(tool) => tool && void navigate({ to: "/admin/projects", search: rowPlace({ tool }) })}
        // Pressed again from inside a tally, it goes back to the tool's list.
        onRepick={(tool) => tool && open(tool)}
        sections={TOOLS.map((tool) => ({ key: tool, label: TOOL_LABELS[tool] }))}
      />
    </div>
  )
}

const ToolsView = blockView({
  kind: "content-tools",
  title: "Research",
  icon: <TelescopeIcon />,
  Draw: ToolsRows,
})

/** The Research block and its "/" entry, under Advanced blocks. */
export const TOOLS_APP_BLOCK: AppBlock = {
  key: "tools",
  label: "Research",
  icon: TelescopeIcon,
  node: TOOLS_BLOCK_NODE,
  extension: blockNode(TOOLS_BLOCK_NODE, {}, ToolsView),
}
