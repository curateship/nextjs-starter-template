import * as React from "react"

import { QuestionDropdown } from "@/components/shared/clicked-dropdown"
import { LoadingRow } from "@/components/ui/loading-row"
import { getDeleteProjectErrorMessage, loadProjectDeleteImpact } from "@/lib/api/social/projects"
import { projectDeleteWords } from "@/lib/content-app/project-delete-words"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * The question before projects are deleted. It counts what goes with them
 * first, and when none of them can go it says why and asks nothing.
 */
export function DeleteProjectsQuestion({
  projects,
  busy,
  onClose,
  onConfirm,
}: {
  /** The projects to delete. Null keeps it shut. */
  projects: ReadonlyArray<{ id: string; name: string }> | null
  busy: boolean
  onClose: () => void
  onConfirm: () => void
}) {
  const idsKey = projects?.map((project) => project.id).join(",") ?? ""
  const [read, setRead] = React.useState<{ key: string; words: string } | null>(null)
  const close = React.useEffectEvent(onClose)

  React.useEffect(() => {
    if (!idsKey) return
    let live = true
    loadProjectDeleteImpact(idsKey.split(","))
      .then((impact) => {
        if (live) setRead({ key: idsKey, words: projectDeleteWords(impact) })
      })
      .catch((error) => {
        if (!live) return
        showErrorToast(getDeleteProjectErrorMessage(error))
        close()
      })
    return () => {
      live = false
      // Counted again the next time: what a project holds changes between two questions.
      setRead(null)
    }
  }, [idsKey])

  const words = read?.key === idsKey ? read.words : null
  const one = projects?.length === 1
  return (
    <QuestionDropdown
      open={projects !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title={one ? `Delete ${projects[0].name}?` : `Delete ${projects?.length ?? 0} projects?`}
      description={words ?? <LoadingRow label="Counting what goes with it" />}
      confirmLabel={one ? "Delete project" : "Delete projects"}
      loading={busy}
      disabled={!words}
      onConfirm={onConfirm}
    />
  )
}
