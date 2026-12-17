import * as React from "react"

import { PickMenuRow } from "@/components/shared/notes/pick-rows"
import { getProjectErrorMessage, listProjects } from "@/lib/api/video/projects"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"

/**
 * Move to, a row of a ⋮ on Content (Tyler, 16 Dec 2026: "Keep Move to, drop
 * Copy to"): a video's moves the whole video, with its history, exports,
 * thumbnails, language copies and posts (`moveVideos` on the server); an
 * upload's moves that one card. The other projects are read as the ⋮ opens.
 * No row while there is no other project.
 */
export function MoveToRow({
  projectId,
  move,
  describeError = getProjectErrorMessage,
  onMoved,
}: {
  /** The project it is in now, left out of the list. */
  projectId: string
  move: (targetProjectId: string) => Promise<unknown>
  describeError?: (failure: unknown) => string
  onMoved: () => void
}) {
  const [projects, setProjects] = React.useState<{ id: string; name: string }[]>([])
  const [busy, setBusy] = React.useState(false)
  React.useEffect(() => {
    let cancelled = false
    listProjects({ pageSize: 100 }).then(
      (list) => {
        if (!cancelled) setProjects(list.projects.filter((project) => project.id !== projectId))
      },
      // No list, no row: pressing nothing cannot fail.
      () => undefined
    )
    return () => {
      cancelled = true
    }
  }, [projectId])
  if (!projects.length) return null
  return (
    <PickMenuRow
      label="Move to"
      value={busy ? "Moving…" : "A project"}
      empty
      disabled={busy}
      options={projects.map((project) => ({ value: project.id, label: project.name }))}
      selected=""
      onPick={(target) => {
        setBusy(true)
        dismissErrorToast()
        move(target).then(
          () => onMoved(),
          (failure: unknown) => {
            showErrorToast(describeError(failure))
            setBusy(false)
          }
        )
      }}
    />
  )
}
