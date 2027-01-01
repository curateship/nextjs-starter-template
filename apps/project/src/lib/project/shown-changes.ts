import * as React from "react"

import type { TaskCard } from "@/lib/api/project/tasks"
import { forgetTask } from "@/lib/project/opened-tasks"

/**
 * Changes to a task drawn before the server has saved them, so a new status or
 * date shows on the click (Tyler, 22 Dec 2026, Polish 7). Each change lies on
 * top of the task as loaded and is taken off once the fresh copy has arrived,
 * or when the save is refused. Taking one off leaves the others, so two quick
 * changes to one task never undo each other. Every list and the open task read
 * the same changes, so they always agree.
 */
type ShownChange = { taskId: string; patch: Partial<TaskCard> }

const NONE: readonly ShownChange[] = []
let shown = NONE
const listeners = new Set<() => void>()

function setShown(next: readonly ShownChange[]) {
  shown = next.length ? next : NONE
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

const useShown = () =>
  React.useSyncExternalStore(
    subscribe,
    () => shown,
    () => NONE
  )

function showChange(taskId: string, patch: Partial<TaskCard>) {
  const change: ShownChange = { taskId, patch }
  setShown([...shown, change])
  return () => setShown(shown.filter((other) => other !== change))
}

function withChanges<T extends TaskCard>(task: T, changes: readonly ShownChange[]): T {
  return changes.reduce<T>((card, change) => (change.taskId === task.id ? { ...card, ...change.patch } : card), task)
}

/** The tasks with every change still being saved on top. */
export function useShownTasks(tasks: TaskCard[]): TaskCard[] {
  const changes = useShown()
  return React.useMemo(
    () => (changes.length ? tasks.map((task) => withChanges(task, changes)) : tasks),
    [changes, tasks]
  )
}

/** One task with every change still being saved on top. */
export function useShownTask<T extends TaskCard>(task: T): T {
  const changes = useShown()
  return React.useMemo(() => withChanges(task, changes), [changes, task])
}

/** Loads the open task's own copy again; the task panel says how while it is open. */
const openTaskLoads = new Map<string, () => Promise<void>>()

export function useOpenTaskLoad(taskId: string, load: () => Promise<void>) {
  React.useEffect(() => {
    openTaskLoads.set(taskId, load)
    return () => {
      if (openTaskLoads.get(taskId) === load) openTaskLoads.delete(taskId)
    }
  }, [taskId, load])
}

/** The open task loads again. Any other is only forgotten, and loads when it is next opened or pointed at. */
export function reloadTask(taskId: string) {
  const load = openTaskLoads.get(taskId)
  if (!load) forgetTask(taskId)
  return load?.()
}

type Reloads = { invalidate: (options: { sync: true }) => Promise<void> }

/**
 * Saves one change with its new value already on screen. `save` reports its
 * own failure and says whether it worked. With `asked`, a window or a row
 * asked for something first, so the value shows only once it has saved.
 */
export async function saveShown({
  router,
  taskId,
  patch,
  save,
  asked = false,
}: {
  router: Reloads
  taskId: string
  patch: Partial<TaskCard>
  save: () => Promise<boolean>
  asked?: boolean
}): Promise<boolean> {
  // `sync`, because a plain reload answers before the fresh tasks are here,
  // and the old value would flash back in between.
  const reload = () => Promise.all([router.invalidate({ sync: true }), reloadTask(taskId)])
  if (asked) {
    if (!(await save())) return false
    const takeOff = showChange(taskId, patch)
    // The window closes now rather than when the lists have loaded again.
    void reload().finally(takeOff)
    return true
  }
  const takeOff = showChange(taskId, patch)
  try {
    const ok = await save()
    if (ok) await reload()
    return ok
  } finally {
    takeOff()
  }
}

/** What a new status changes on the task besides itself, as the server sets it. */
export function statusPatch(status: TaskCard["status"], stuckReason: string | null = null): Partial<TaskCard> {
  return { status, stuckReason, completedAt: status === "done" ? new Date().toISOString() : null }
}

/** Handed to someone, or to nobody. Anyone but me has to accept it first. */
export function assigneePatch(
  person: { id: string; name: string; avatarUrl?: string } | null,
  myUserId: string | undefined,
  note: string | null = null
): Partial<TaskCard> {
  return {
    assignee: person && { id: person.id, name: person.name, avatarUrl: person.avatarUrl ?? "" },
    waiting: Boolean(person) && person?.id !== myUserId,
    handoverNote: note,
    handedBack: null,
    formerAssigneeName: null,
  }
}
