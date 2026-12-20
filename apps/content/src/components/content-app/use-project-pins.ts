import * as React from "react"
import { useRouter } from "@tanstack/react-router"

import { getProjectErrorMessage, pinProject, type ProjectRow } from "@/lib/api/social/projects"
import { useAsyncAction } from "@/lib/hooks/use-async-action"

/**
 * The projects with their pins, and the one thing that changes a pin. The row
 * moves at once, and goes back with the reason if the save is refused.
 */
export function useProjectPins(saved: ProjectRow[]) {
  const router = useRouter()
  const [run] = useAsyncAction(getProjectErrorMessage)
  const [projects, show] = React.useOptimistic(saved, (now, { id, pinned }: { id: string; pinned: boolean }) =>
    now.map((project) => (project.id === id ? { ...project, pinned } : project))
  )
  const pin = (id: string, pinned: boolean) =>
    React.startTransition(async () => {
      show({ id, pinned })
      await run(async () => {
        await pinProject(id, pinned)
        await router.invalidate()
      })
    })
  return { projects, pin }
}
