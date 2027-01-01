import * as React from "react"
import { FolderOpenIcon } from "lucide-react"

import { blockView, useBlockCount } from "@/components/shared/notes/block-card"
import { blockNode, type AppBlock } from "@/components/shared/notes/note-block-nodes"
import { SideRows } from "@/components/shared/notes/side-rows"
import { ANTI_DETECT_PROJECTS_NODE } from "@/lib/anti-detect/page"

/** Every project, pinned first, each with how many of the open section's rows are its own. Null while there is no dashboard. */
type ProjectPicks = {
  /** `words`, when given, takes the count's place: "8 Good, 1 Bad". */
  projects: { id: string; name: string; count: number | null; words?: string }[]
  /** The project the sections are narrowed to, or "". */
  picked: string
  /** Narrows to a project; "" lets it go. */
  onPick: (projectId: string) => void
}

const Picks = React.createContext<ProjectPicks | null>(null)
export const ProjectPicksProvider = Picks.Provider

/** A click narrows every section to what one project's accounts use, and a click on the picked one lets it go. */
function ProjectsBlock() {
  const picks = React.useContext(Picks)
  useBlockCount(picks?.projects.length || undefined)
  if (!picks) return <p className="p-3 text-xs text-muted-foreground">This block shows on the Anti Detect dashboard.</p>
  return (
    <SideRows
      empty="No projects yet. New project on the Projects dashboard makes one."
      rows={picks.projects.map((project) => ({
        key: project.id,
        name: project.name,
        value: project.words ?? project.count?.toLocaleString(),
        picked: picks.picked === project.id,
        onPress: () => picks.onPick(picks.picked === project.id ? "" : project.id),
      }))}
    />
  )
}

/** The block in the "/" list. Its node and kind are saved, so neither is ever renamed. */
export const PROJECTS_APP_BLOCK: AppBlock = {
  key: "promoProjects",
  label: "Projects",
  icon: FolderOpenIcon,
  node: ANTI_DETECT_PROJECTS_NODE,
  extension: blockNode(
    ANTI_DETECT_PROJECTS_NODE,
    {},
    blockView({ kind: "promo-anti-detect-projects", title: "Projects", icon: <FolderOpenIcon />, Draw: ProjectsBlock })
  ),
}
