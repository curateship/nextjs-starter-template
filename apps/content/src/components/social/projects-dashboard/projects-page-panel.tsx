import type * as React from "react"

import { DashboardPagePanel, type DashboardPageApi } from "@/components/dashboard-page/dashboard-page-panel"
import {
  PROJECTS_APP_BLOCKS,
  ProjectsBlocksProvider,
  ProjectsSectionsBlock,
  type ProjectsBlocks,
} from "@/components/social/projects-dashboard/projects-blocks"
import type { TabbedMenuState } from "@/components/shared/notes/tabbed-menu"
import {
  COMMENTING_APP_BLOCK,
  CommentingBlocksProvider,
  type CommentingBlocksValue,
} from "@/components/content-app/commenting-blocks"
import { TOOLS_APP_BLOCK, ToolsBlockProvider } from "@/components/content-app/channel-tracker/tools-block"
import type { ToolKey } from "@/lib/content-app/channel-tracker/tools-search"
import {
  getProjectsDashboardErrorMessage,
  lockProjectsPage,
  saveProjectsPage,
  setProjectsPageCoverPhoto,
} from "@/lib/api/social/projects-dashboard"
import type { StoredPage } from "@/lib/notes/page-body"
import { cn } from "@/lib/utils"

const API: DashboardPageApi = {
  save: saveProjectsPage,
  lock: lockProjectsPage,
  setCover: setProjectsPageCoverPhoto,
  message: getProjectsDashboardErrorMessage,
}

/** Dashboards, then the Tools block (`tools-block.tsx`) and the Commenting block (`commenting-blocks.tsx`). */
const APP_BLOCKS = [...PROJECTS_APP_BLOCKS, TOOLS_APP_BLOCK, COMMENTING_APP_BLOCK]

/**
 * The Projects dashboard's left panel (Tyler, 12 Nov 2026): the shared
 * `DashboardPagePanel` titled Projects, with the Dashboards block, the Tools
 * block (`tools.md`), and the Commenting block once a project uses Reddit, X,
 * Medium or LinkedIn (`commenting.md`).
 */
export function ProjectsPagePanel({
  blocks,
  commenting,
  tool,
  ...rest
}: {
  page: StoredPage | null
  error: string | null
  onRetry: () => void
  blocks: ProjectsBlocks
  commenting: CommentingBlocksValue
  /** The tool of the Tools block showing in the middle, whose row is picked. */
  tool: ToolKey | null
  widgets: React.ReactNode
  menuState: TabbedMenuState
  onPageChange: (page: StoredPage) => void
}) {
  // The Commenting block shows only inside a project that comments (Tyler, 28 Nov 2026: "it should only
  // appear when inside a project that has commetning enablked"). It stays on the page, in its place, so
  // it comes back there; outside one it is not drawn.
  const hideCommenting = commenting.inUse.length === 0
  return (
    <div className={cn("contents", hideCommenting && "[&_[data-page-block=content-commenting]]:hidden")}>
    <DashboardPagePanel
      {...rest}
      title="Projects"
      api={API}
      appBlocks={APP_BLOCKS}
      blocks={(children) => (
        <ProjectsBlocksProvider value={blocks}>
          <ToolsBlockProvider value={{ showing: tool }}>
            <CommentingBlocksProvider value={commenting}>{children}</CommentingBlocksProvider>
          </ToolsBlockProvider>
        </ProjectsBlocksProvider>
      )}
      sectionsBlock={<ProjectsSectionsBlock />}
    />
    </div>
  )
}
