import * as React from "react"
import { useRowPlace } from "@/components/content-app/row-places"
import { useNavigate } from "@tanstack/react-router"
import { PencilRulerIcon } from "lucide-react"

import { blockView } from "@/components/shared/notes/block-card"
import { DashboardsRows } from "@/components/shared/notes/dashboards-rows"
import { blockNode, type AppBlock } from "@/components/shared/notes/note-block-nodes"
import { EDITOR_LABELS, EDITORS, type EditorKey } from "@/lib/content-app/editors"
import { WRAP_ROW_NAMES } from "@/lib/content-app/wrap-row-names"
import { EDITORS_BLOCK_NODE } from "@/lib/social/projects-dashboard-page"

/**
 * The Editors block on the Projects dashboard's left page
 * (`workspace/docs/editors-block.md`; Tyler, 3 Dec 2026: "2 blocks. One
 * called "Editors" the other renamed to "Research""). A row per editor, Video
 * editor, Carousel editor and Thumbnail editor, each opening a table of the
 * projects that hold what it makes in the middle and right of the Projects
 * dashboard, No project last. It sits under the Dashboards block, above
 * Research. Its ⋮ moves it, and Delete block hides it; "/" puts it back.
 *
 * It draws what the page hands down through `EditorsBlockProvider`: the
 * editor showing, whose row is picked.
 */

const EditorsBlockContext = React.createContext<{ showing: EditorKey | null } | null>(null)

export const EditorsBlockProvider = EditorsBlockContext.Provider

function EditorsRows() {
  const editors = React.useContext(EditorsBlockContext)
  const navigate = useNavigate()
  const rowPlace = useRowPlace()
  const open = (editor: EditorKey) => void navigate({ to: "/admin/projects", search: { editor } })
  if (!editors) return <p className="p-3 text-xs text-muted-foreground">This block shows on the Projects dashboard.</p>
  return (
    // An editor's name wraps to a second line rather than being cut ("Thumbnail edi…" in the narrowest left
    // panel), as Research's do. The rows are the shell's, which cut every name, so the wrap is set from here.
    <div className={WRAP_ROW_NAMES}>
      <DashboardsRows
        current={editors.showing ?? ""}
        // It reopens the project and the item it showed when it was left (coming-back.md).
        onPick={(editor) => editor && void navigate({ to: "/admin/projects", search: rowPlace({ editor }) })}
        // Pressed again from inside a project's list, it goes back to the Projects table.
        onRepick={(editor) => editor && open(editor)}
        sections={EDITORS.map((editor) => ({ key: editor, label: EDITOR_LABELS[editor] }))}
      />
    </div>
  )
}

const EditorsView = blockView({
  kind: "content-editors",
  title: "Editors",
  icon: <PencilRulerIcon />,
  Draw: EditorsRows,
})

/** The Editors block and its "/" entry, under Advanced blocks. */
export const EDITORS_APP_BLOCK: AppBlock = {
  key: "editors",
  label: "Editors",
  icon: PencilRulerIcon,
  node: EDITORS_BLOCK_NODE,
  extension: blockNode(EDITORS_BLOCK_NODE, {}, EditorsView),
}
