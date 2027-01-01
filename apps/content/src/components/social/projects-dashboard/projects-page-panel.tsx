import type * as React from "react"

import { DashboardPagePanel, type DashboardPageApi } from "@/components/shared/three-panel/page-panel"
import { dashboardsBlock } from "@/components/shared/three-panel/dashboards-block"
import {
  COMMENTING_APP_BLOCK,
  CommentingBlocksProvider,
  type CommentingBlocksValue,
} from "@/components/content-app/commenting-blocks"
import { TOOLS_APP_BLOCK, ToolsBlockProvider } from "@/components/content-app/channel-tracker/tools-block"
import { EDITORS_APP_BLOCK, EditorsBlockProvider } from "@/components/content-app/editors-block"
import type { ToolKey } from "@/lib/content-app/channel-tracker/tools-search"
import type { EditorKey } from "@/lib/content-app/editors"
import {
  getProjectsDashboardErrorMessage,
  lockProjectsPage,
  saveProjectsPage,
  setProjectsPageCoverPhoto,
} from "@/lib/api/social/projects-dashboard"
import { WRAP_ROW_NAMES } from "@/lib/content-app/wrap-row-names"
import { PROJECTS_SECTIONS_NODE } from "@/lib/social/projects-dashboard-page"

const API: DashboardPageApi = {
  save: saveProjectsPage,
  lock: lockProjectsPage,
  setCover: setProjectsPageCoverPhoto,
  message: getProjectsDashboardErrorMessage,
}

/**
 * Dashboards, then the Editors block (`editors-block.tsx`), the Research block (`tools-block.tsx`) and the
 * Commenting block (`commenting-blocks.tsx`).
 */
const APP_BLOCKS = [
  dashboardsBlock({ key: "promoSections", node: PROJECTS_SECTIONS_NODE, kind: "promo-sections" }),
  EDITORS_APP_BLOCK,
  TOOLS_APP_BLOCK,
  COMMENTING_APP_BLOCK,
]

/**
 * The Projects dashboard's left panel, the shell's `DashboardPagePanel` titled
 * Projects, with the Dashboards block, the Editors block (`editors-block.md`),
 * the Research block (`tools.md`), and the Commenting block once a project
 * uses Reddit, X, Medium or LinkedIn (`commenting.md`).
 */
export function ProjectsPagePanel({
  commenting,
  tool,
  editor,
  opener,
  ...rest
}: {
  commenting: CommentingBlocksValue
  /** The tool of the Research block showing in the middle, whose row is picked. */
  tool: ToolKey | null
  /** The editor of the Editors block showing in the middle, whose row is picked. */
  editor: EditorKey | null
  /** What opens the ⋮ at a setting, drawn in the panel whatever else of it has been read. */
  opener: React.ReactNode
} & Omit<React.ComponentProps<typeof DashboardPagePanel>, "title" | "api" | "appBlocks" | "blocks">) {
  // The Commenting block shows only inside a project that comments (Tyler, 28 Nov 2026: "it should only
  // appear when inside a project that has commetning enablked"). It stays on the page, in its place, so
  // it comes back there; outside one it is not drawn.
  const hideCommenting = commenting.inUse.length === 0
  return (
    <>
    {opener}
    <DashboardPagePanel
      {...rest}
      title="Projects"
      api={API}
      appBlocks={APP_BLOCKS}
      hiddenBlocks={hideCommenting ? [COMMENTING_APP_BLOCK.node] : undefined}
      blocks={(children) => (
        <EditorsBlockProvider value={{ showing: editor }}>
          <ToolsBlockProvider value={{ showing: tool }}>
            <CommentingBlocksProvider value={commenting}>
              <div className={WRAP_ROW_NAMES}>{children}</div>
            </CommentingBlocksProvider>
          </ToolsBlockProvider>
        </EditorsBlockProvider>
      )}
    />
    </>
  )
}
