import { loadTask, type TaskDetail } from "@/lib/api/project/tasks"

/**
 * The tasks already loaded since the page loaded, so opening one again draws
 * it at once from the last copy while a fresh copy loads behind it (Tyler,
 * 26 Oct 2026: "the task panel should not load every time"). A task is also
 * loaded while the mouse is on its row, without marking its chat read. Capped
 * so a long session doesn't keep every task it ever opened.
 */
const kept = new Map<string, TaskDetail>()
const TASKS_KEPT = 50
/** The ones on their way, so pointing and then opening share one request. */
const ahead = new Map<string, Promise<TaskDetail>>()

export const keptTask = (taskId: string) => kept.get(taskId)

export function keepTask(taskId: string, detail: TaskDetail) {
  kept.delete(taskId)
  kept.set(taskId, detail)
  const [oldest] = kept.keys()
  if (kept.size > TASKS_KEPT) kept.delete(oldest)
}

/** A task changed from outside its panel, so what was kept is old. All of them, with no id. */
export function forgetTask(taskId?: string) {
  if (taskId) {
    kept.delete(taskId)
    ahead.delete(taskId)
  } else {
    kept.clear()
    ahead.clear()
  }
}

/** The task as last loaded, or loaded now without reading its chat. */
export function taskAhead(taskId: string): Promise<TaskDetail> {
  const now = kept.get(taskId)
  if (now) return Promise.resolve(now)
  const waiting = ahead.get(taskId)
  if (waiting) return waiting
  const loading = loadTask(taskId, { read: false })
  ahead.set(taskId, loading)
  loading.then(
    (detail) => {
      // Forgotten meanwhile, or opened: a newer copy is the one to keep.
      if (ahead.get(taskId) !== loading) return
      ahead.delete(taskId)
      if (!kept.has(taskId)) keepTask(taskId, detail)
    },
    () => {
      if (ahead.get(taskId) === loading) ahead.delete(taskId)
    }
  )
  return loading
}

/** For `prefetchHandlers`: a task that won't load says so once it is opened. */
export const prefetchTask = (taskId: string) => void taskAhead(taskId).catch(() => undefined)

/**
 * The open task's own notes, which empty themselves: words still being typed
 * there would otherwise save over the empty ones.
 */
const openNotes = new Map<string, () => Promise<boolean>>()

export const emptyOpenNotes = (taskId: string) => openNotes.get(taskId)

export function registerOpenNotes(taskId: string, empty: () => Promise<boolean>) {
  openNotes.set(taskId, empty)
  return () => {
    if (openNotes.get(taskId) === empty) openNotes.delete(taskId)
  }
}
