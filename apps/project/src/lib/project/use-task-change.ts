import * as React from "react"
import { useRouter } from "@tanstack/react-router"

import type { TaskCard } from "@/lib/api/project/tasks"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { getProjectErrorMessage } from "@/lib/project/errors"
import { reloadTask, saveShown } from "@/lib/project/shown-changes"

/**
 * Saves a change to one task, then loads the lists and its open copy again. A
 * refusal says why and answers false. `patch` is what the task reads once
 * saved, shown on the click; `asked` when a reason or a note was asked for
 * first, so it shows once saved.
 */
export type Change = (work: () => Promise<unknown>, patch?: Partial<TaskCard>, asked?: boolean) => Promise<boolean>

/** `changeOf(taskId)` saves that task: the open one, or any row of a list. */
export function useTaskChange() {
  const router = useRouter()
  const [run, busy] = useAsyncAction(getProjectErrorMessage)
  const changeOf = React.useCallback(
    (taskId: string): Change =>
      async (work, patch, asked) => {
        if (patch) return saveShown({ router, taskId, patch, save: () => run(work), asked })
        const ok = await run(work)
        if (ok) await Promise.all([reloadTask(taskId), router.invalidate()])
        return ok
      },
    [router, run]
  )
  return { changeOf, busy }
}
