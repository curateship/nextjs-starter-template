import * as React from "react"

import type { AppBlock } from "@/components/shared/notes/note-block-nodes"
import { dashboardsBlock } from "@/components/shared/three-panel/dashboards-block"
import { AUTOMATION_SECTIONS_NODE } from "@/lib/automations/automation-page"

/**
 * Reads the Dashboards block's counts again. A run started or decided on an
 * open canvas does not send the route's loader round, so the canvas asks for
 * the counts itself; without it the Waiting on you pill stays at its old
 * number until the next section switch.
 */
export const RefreshAutomationCounts = React.createContext<() => void>(() => {})

/** The page's own block, the Dashboards block (Tyler, 9 Nov 2026: "The dashboard block can have: Automations, Runs and Waiting on you"). */
export const AUTOMATION_APP_BLOCKS: readonly AppBlock[] = [
  dashboardsBlock({ key: "sections", node: AUTOMATION_SECTIONS_NODE, kind: "automation-sections" }),
]
