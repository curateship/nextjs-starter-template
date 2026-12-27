import * as React from "react"
import { useRouter } from "@tanstack/react-router"

import { Input } from "@/components/ui/input"
import { saveTask, type TaskCard } from "@/lib/api/project/tasks"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { getProjectErrorMessage } from "@/lib/project/errors"
import { LIMITS } from "@/lib/project/rules"
import { saveShown } from "@/lib/project/shown-changes"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

/** The task whose name is being typed over, and the words it starts from when not its own name. */
type Renaming = { taskId: string; text?: string }

const TaskRename = React.createContext<{
  renaming: Renaming | null
  save: (task: TaskCard, text: string) => void
  stop: () => void
} | null>(null)

/** What does a job of its own on a task, so a double-click on it renames nothing. */
const CONTROLS =
  "a, button, input, select, textarea, label, [tabindex], [role=checkbox], [data-column=actions], [data-column=select]"

/** A double-click's two clicks land within this; an older first click belonged to something else. */
const DOUBLE_CLICK_MS = 1000

/** The task a click landed on, or null on empty space or on one of the task's own buttons. */
function clickedTaskId(target: EventTarget | null, area: Element): string | null {
  if (!(target instanceof Element)) return null
  const row = target.closest<HTMLElement>("[data-task-id]")
  if (!row || !area.contains(row)) return null
  const control = target.closest(CONTROLS)
  // The button a whole card or name is drawn as opens the task, so it is the task.
  const own = control && control !== row && row.contains(control) && !control.hasAttribute("data-shows-record")
  return own || target.closest("[data-column=actions]") ? null : (row.dataset.taskId ?? null)
}

/**
 * The tasks of a tab, where a double-click on one renames it in place (Tyler,
 * 27 Dec 2026: "Double clicking on a task let me rename it"): a List row, a
 * Board card, a Calendar chip and a Timeline row, all found by the
 * `data-task-id` a right-click reads too.
 *
 * The first click still opens the task on the right. When that opens a shut
 * right panel, the list slides under the mouse, so the second click counts for
 * the task the first one landed on, whatever is there by then, and opens
 * nothing.
 */
export function TaskRenameArea({
  readOnly,
  onMouseDown,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  /** An archived project's tasks keep their names. */
  readOnly: boolean
}) {
  const router = useRouter()
  const [run] = useAsyncAction(getProjectErrorMessage)
  const [renaming, setRenaming] = React.useState<Renaming | null>(null)
  const first = React.useRef<{ taskId: string | null; at: number }>({ taskId: null, at: 0 })

  /** The new name shows at once. A refused one comes back with its words still in the field. */
  const save = React.useCallback(
    async (task: TaskCard, text: string) => {
      setRenaming(null)
      const title = text.trim()
      if (title === task.title) return
      if (!title) {
        showErrorToast("The task title can't be empty.")
        return
      }
      const ok = await saveShown({
        router,
        taskId: task.id,
        patch: { title },
        save: () => run(() => saveTask({ taskId: task.id, title })),
      })
      if (!ok) setRenaming((now) => now ?? { taskId: task.id, text })
    },
    [router, run]
  )
  const value = React.useMemo(
    () => ({
      renaming,
      save: (task: TaskCard, text: string) => void save(task, text),
      stop: () => setRenaming(null),
    }),
    [renaming, save]
  )

  return (
    <TaskRename.Provider value={value}>
      <div
        {...props}
        onMouseDown={(event) => {
          onMouseDown?.(event)
          // The second press would pick the word under it.
          if (event.detail === 2 && !readOnly && clickedTaskId(event.target, event.currentTarget)) event.preventDefault()
        }}
        onClickCapture={(event) => {
          if (readOnly) return
          if (event.detail === 1) {
            first.current = { taskId: clickedTaskId(event.target, event.currentTarget), at: event.timeStamp }
            return
          }
          const { taskId, at } = first.current
          first.current = { taskId: null, at: 0 }
          if (event.detail !== 2 || !taskId || event.timeStamp - at > DOUBLE_CLICK_MS) return
          event.stopPropagation()
          setRenaming({ taskId })
        }}
      >
        {children}
      </div>
    </TaskRename.Provider>
  )
}

/** Whether this task's name is being typed over, so its row draws `TaskNameField` in the name's place. */
export function useIsRenaming(taskId: string) {
  return React.useContext(TaskRename)?.renaming?.taskId === taskId
}

/**
 * The name as a field, all of it picked. Enter or a click elsewhere saves,
 * Escape puts it back, and an empty one is refused, as the title on the right
 * does.
 */
export function TaskNameField({ task, className }: { task: TaskCard; className?: string }) {
  const rename = React.useContext(TaskRename)
  const field = React.useRef<HTMLInputElement>(null)
  const [text, setText] = React.useState(rename?.renaming?.text ?? task.title)
  // Enter takes the field away, and a field that goes also loses the keyboard, which would save twice.
  const finished = React.useRef(false)

  React.useEffect(() => {
    field.current?.focus({ preventScroll: true })
    field.current?.select()
  }, [])

  function finish(keep: boolean) {
    if (finished.current) return
    finished.current = true
    if (keep) rename?.save(task, text)
    else rename?.stop()
  }

  return (
    <Input
      ref={field}
      aria-label={`Rename ${task.title}`}
      // Read by the task's own panel, which leaves the keyboard here as it opens.
      data-task-name-field=""
      value={text}
      maxLength={LIMITS.taskTitle}
      onChange={(event) => setText(event.target.value)}
      onBlur={() => finish(true)}
      onKeyDown={(event) => {
        // Kept from the page, whose windows and panels listen for Escape too.
        event.stopPropagation()
        // Enter that picks a word while typing Vietnamese or Japanese isn't the end of the name.
        if (event.nativeEvent.isComposing) return
        if (event.key === "Enter") finish(true)
        if (event.key === "Escape") finish(false)
      }}
      className={cn("h-7 min-w-0 px-1.5 font-medium", className)}
    />
  )
}
