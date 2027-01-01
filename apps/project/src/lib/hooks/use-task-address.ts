import * as React from "react"
import { useNavigate, useRouter } from "@tanstack/react-router"

/**
 * The open task lives in the address as `?task=<id>`, so a pasted link or a
 * bell notice opens it. Opening a task while another is open swaps one for the
 * other without a new step in the browser's history, so Back returns to the
 * list rather than to the task before. On the Team dashboard it takes the place
 * of the open meeting or person, since the right panel shows one thing.
 */
export function useTaskAddress() {
  const navigate = useNavigate()
  const router = useRouter()

  const open = React.useCallback(
    (taskId: string) => {
      const { task: showing, meeting, teammate } = router.state.location.search as { task?: unknown; meeting?: unknown; teammate?: unknown }
      if (showing === taskId && !meeting && !teammate) return
      void navigate({
        to: ".",
        replace: typeof showing === "string" && showing !== "",
        search: (previous: Record<string, unknown>) => ({ ...previous, task: taskId, meeting: undefined, at: undefined, teammate: undefined }),
      })
    },
    [navigate, router]
  )

  return { open }
}
