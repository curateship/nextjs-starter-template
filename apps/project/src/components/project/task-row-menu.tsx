import * as React from "react"

import { CrmRowMenu } from "@/components/crm/crm-row"
import { useTaskActions } from "@/components/project/task-actions"
import { useRowActions } from "@/components/shared/three-panel/row-actions"
import type { TaskCard, TaskDetail } from "@/lib/api/project/tasks"
import { keptTask, taskAhead } from "@/lib/project/opened-tasks"
import { pickedWordsUnder, readRightClick, type RightClickTarget } from "@/lib/project/right-click"

type Point = { x: number; y: number }

/**
 * A task's menu on any tab that draws tasks: a right-click on a row, card, chip
 * or bar, and the ⋮ of a Board card. It holds what the task's own footer holds,
 * from the one list in `task-actions.tsx` (Shell look, part 13). A right-click
 * on empty space is handed back, where a new task starts.
 *
 * Spread `area` on the box round the tab and draw `drawn` beside it.
 */
export function useTaskRowMenu({
  taskOf,
  readOnly = false,
  canDelete,
  massSelect,
  onEmpty,
}: {
  taskOf: (taskId: string) => TaskCard | undefined
  /** An archived project: nothing starts there, and a task only offers what changes nothing. */
  readOnly?: boolean
  canDelete: (task: TaskCard) => boolean
  /** Where the tab has Mass select. Turned on from a task, that task starts ticked. */
  massSelect: { on: boolean; onToggle: (taskId: string) => void } | null
  onEmpty: (target: Extract<RightClickTarget, { kind: "new" }>, at: Point) => void
}) {
  const { actionsOf, asked } = useTaskActions()
  const row = useRowActions()
  const [menu, setMenu] = React.useState<(Point & { taskId: string; ticks: boolean }) | null>(null)
  // Whether the right button went down on words already picked; read before a Mac picks the word under it.
  const rightPress = React.useRef(false)
  const actions = (task: TaskCard, detail: TaskDetail | undefined) =>
    actionsOf(task, detail, { readOnly, canDelete: canDelete(task) })
  const task = menu ? taskOf(menu.taskId) : undefined

  /** A text box, a link or picked words keep the browser's own menu. */
  function onContextMenu(event: React.MouseEvent) {
    const onPickedWords = rightPress.current
    rightPress.current = false
    // A dropdown opened from inside the tab is drawn elsewhere on the page but
    // still passes its right-clicks up to here; it keeps the browser's.
    if (!(event.target instanceof Element) || !event.currentTarget.contains(event.target)) return
    const target = readRightClick(event.target, onPickedWords)
    if (!target || (target.kind === "new" ? readOnly : !taskOf(target.taskId))) return
    // The keyboard's menu key has no mouse position, so the menu opens under what has focus.
    const box = event.target.getBoundingClientRect()
    const at = event.clientX || event.clientY ? { x: event.clientX, y: event.clientY } : { x: box.left, y: box.bottom }
    // The word a Mac picks under the right button isn't the person's, so it doesn't stay picked.
    if (!onPickedWords) window.getSelection()?.removeAllRanges()
    event.preventDefault()
    setMenu(target.kind === "task" ? { ...at, taskId: target.taskId, ticks: true } : null)
    if (target.kind === "new") onEmpty(target, at)
  }

  return {
    area: {
      onPointerDown: (event: React.PointerEvent) => {
        if (event.button === 2) rightPress.current = pickedWordsUnder(event.target)
      },
      onContextMenu,
    },
    /** The ⋮ of a card. */
    openAt: (taskId: string, at: Point) => setMenu({ ...at, taskId, ticks: false }),
    /** A row's bin. */
    remove: (task: TaskCard) => {
      const action = actions(task, undefined).find((one) => one.tick === "delete")
      if (action) row.start(action)
    },
    drawn: (
      <>
        {menu && task ? (
          <WithDetail key={menu.taskId} taskId={menu.taskId}>
            {(detail) => (
              <CrmRowMenu
                at={menu}
                massSelect={
                  massSelect && menu.ticks
                    ? { on: massSelect.on, onToggle: () => massSelect.onToggle(menu.taskId) }
                    : null
                }
                items={row.items(actions(task, detail))}
                onClose={() => setMenu(null)}
              />
            )}
          </WithDetail>
        ) : null}
        {row.asked}
        {asked}
      </>
    ),
  }
}

/** The task as opened, read while the menu is up when the mouse had not been on it long enough. */
function WithDetail({ taskId, children }: { taskId: string; children: (detail: TaskDetail | undefined) => React.ReactNode }) {
  const [detail, setDetail] = React.useState(() => keptTask(taskId))
  React.useEffect(() => {
    let shown = true
    // One that can't be read keeps the actions its list knows about.
    taskAhead(taskId).then(
      (next) => shown && setDetail(next),
      () => undefined
    )
    return () => {
      shown = false
    }
  }, [taskId])
  return children(detail)
}
