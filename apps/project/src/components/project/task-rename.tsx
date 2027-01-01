import * as React from "react"
import { useRouter } from "@tanstack/react-router"

import { NameField, RenameArea } from "@/components/project/rename-area"
import { saveTask, type TaskCard } from "@/lib/api/project/tasks"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { getProjectErrorMessage } from "@/lib/project/errors"
import { LIMITS } from "@/lib/project/rules"
import { saveShown } from "@/lib/project/shown-changes"

/**
 * The tasks of a tab, where a double-click on one renames it in place: a List
 * row, a Board card, a Calendar chip and a Timeline row. The new name shows at
 * once, on every tab that has the task.
 */
export function TaskRenameArea(props: Omit<React.ComponentProps<typeof RenameArea>, "noun" | "onSave">) {
  const router = useRouter()
  const [run] = useAsyncAction(getProjectErrorMessage)
  const save = React.useCallback(
    async (taskId: string, title: string) =>
      Boolean(await saveShown({ router, taskId, patch: { title }, save: () => run(() => saveTask({ taskId, title })) })),
    [router, run]
  )
  return <RenameArea {...props} noun="task" onSave={save} />
}

/** A task's name as a field (`NameField`). */
export function TaskNameField({ task, className }: { task: TaskCard; className?: string }) {
  return <NameField id={task.id} name={task.title} maxLength={LIMITS.taskTitle} className={className} />
}
