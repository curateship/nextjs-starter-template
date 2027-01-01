import * as React from "react"
import { getRouteApi, useNavigate, useRouter } from "@tanstack/react-router"

import { rowAfter } from "@/components/shared/three-panel/record-actions"

const authenticatedRoute = getRouteApi("/_authenticated")

/**
 * The right panel always holds a task (Tyler, 23 Oct 2026: "There is no 'x'
 * icon to close the right panel to show an empty panel. The first load always
 * show the first task and then it remembers what task I'm on afterwards").
 *
 * On arrival with no `?task=` in the address, the task last open here opens
 * again, or the list's first row when that task is no longer listed. A link's
 * own task wins. Whenever the address loses its task after that, a deleted one
 * gives way to the next row, and one the browser's Back undid opening to the
 * first. The move replaces the address. The task is kept in this browser, once per person.
 *
 * Returns the id this last opened by itself, so a narrow screen stays on the
 * list instead of jumping to a task nobody pressed.
 */
export function useRememberedTask({
  storageKey,
  taskId,
  ids,
}: {
  storageKey: string
  /** The address's `?task=`. */
  taskId: string | undefined
  /** The list's rows as shown, first row first; null until the list has drawn. */
  ids: string[] | null
}) {
  const navigate = useNavigate()
  const { user } = authenticatedRoute.useLoaderData()
  const key = `${storageKey}:${user.id}`
  const arrivedRef = React.useRef(false)
  // A move waiting on its microtask, so a second pass doesn't open twice.
  const openingRef = React.useRef(false)
  const [quiet, setQuiet] = React.useState<string | null>(null)
  // Once another task is open, the one opened by itself is forgotten, so
  // pressing it again later shows it on a narrow screen, as the shell's
  // dashboards do (`ThreePanels`' quiet record).
  if (quiet !== null && taskId !== undefined && taskId !== quiet) setQuiet(null)
  /** The open task, and the list as it was while it still held it. */
  const lastOpen = React.useRef<{ taskId: string; rows: string[] } | null>(null)
  const idsJson = ids ? JSON.stringify(ids) : null

  React.useEffect(() => {
    if (idsJson === null || openingRef.current) return
    const arriving = !arrivedRef.current
    arrivedRef.current = true
    const rows = JSON.parse(idsJson) as string[]
    if (taskId) {
      if (rows.includes(taskId)) lastOpen.current = { taskId, rows }
      return
    }
    const saved = arriving ? readTask(key) : null
    const was = lastOpen.current
    // Deleted, so the one below it opens, or the one above when it was the last (Shell look, part 23).
    const next = was && !rows.includes(was.taskId) ? rowAfter(was.rows, was.taskId, was.rows.filter((id) => !rows.includes(id))) : undefined
    const pick = saved && rows.includes(saved) ? saved : (next ?? rows[0])
    if (!pick) return
    openingRef.current = true
    // Off the effect's own pass, so the quiet id and the address change in one render.
    void Promise.resolve()
      .then(() => {
        setQuiet(pick)
        return navigate({
          to: ".",
          replace: true,
          search: (previous: Record<string, unknown>) => ({ ...previous, task: pick }),
        })
      })
      .finally(() => {
        openingRef.current = false
      })
  }, [idsJson, taskId, key, navigate])

  React.useEffect(() => {
    if (taskId) writeTask(key, taskId)
  }, [taskId, key])

  return quiet
}

/**
 * After tasks go to the bin: the lists load again without them, and only then
 * does the open one leave the address, if it was among them. The other way round, the
 * first row could still be the task just deleted, and it would open again.
 */
export function useAfterDelete() {
  const router = useRouter()
  const navigate = useNavigate()
  return React.useCallback(
    async (...taskIds: string[]) => {
      await router.invalidate({ sync: true })
      const open = (router.state.location.search as { task?: string }).task
      if (!open || !taskIds.includes(open)) return
      await navigate({
        to: ".",
        replace: true,
        search: (previous: Record<string, unknown>) => ({ ...previous, task: undefined }),
      })
    },
    [navigate, router]
  )
}

function readTask(key: string): string | null {
  try {
    const saved = localStorage.getItem(key)
    return saved && /^[\w-]{1,36}$/.test(saved) ? saved : null
  } catch {
    return null
  }
}

function writeTask(key: string, taskId: string) {
  try {
    localStorage.setItem(key, taskId)
  } catch {
    // Storage may be blocked; the dashboard still opens its first task.
  }
}
