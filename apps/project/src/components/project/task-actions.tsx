import * as React from "react"
import { getRouteApi, useNavigate, useRouter } from "@tanstack/react-router"
import {
  BellIcon,
  BellOffIcon,
  CalendarCheckIcon,
  CalendarClockIcon,
  CheckIcon,
  ClipboardCheckIcon,
  EraserIcon,
  FolderInputIcon,
  HeartIcon,
  HistoryIcon,
  LockIcon,
  LockOpenIcon,
  Trash2Icon,
  UndoIcon,
  XIcon,
} from "lucide-react"
import { toast } from "sonner"

import { NoteVersionsList } from "@/components/project/task-notes"
import { AskTimeView, HandBackView, KeepDateView, MoveView, SendBackView } from "@/components/project/task-questions"
import { DropdownView } from "@/components/shared/dropdown-view"
import type { RecordAction } from "@/components/shared/record-footer"
import { duplicateAction } from "@/components/shared/three-panel/record-actions"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { loadTeamDaysOff } from "@/lib/api/project/team-running"
import {
  acceptProjectTask,
  answerMoreTaskTime,
  deleteProjectTask,
  duplicateProjectTask,
  followProjectTask,
  moveProjectTask,
  reviewProjectTask,
  saveTask,
  setStatus,
  thankForProjectTask,
  type TaskCard,
  type TaskDetail,
} from "@/lib/api/project/tasks"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { emptyWrittenPageBody } from "@/lib/pages/written-page-body"
import { canDoToday, todayKey } from "@/lib/project/dates"
import { dayOffNote } from "@/lib/project/days-off"
import { getProjectErrorMessage } from "@/lib/project/errors"
import { readTaskNotes, taskNotesAreEmpty } from "@/lib/project/notes"
import { emptyOpenNotes, forgetTask } from "@/lib/project/opened-tasks"
import { BIN_DAYS } from "@/lib/project/rules"
import { statusPatch } from "@/lib/project/shown-changes"
import { useTeamId } from "@/lib/project/team-scope"
import { useAfterDelete } from "@/lib/project/use-remembered-task"
import { useTaskChange } from "@/lib/project/use-task-change"

const authenticatedRoute = getRouteApi("/_authenticated")

const DELETE_TASK_DETAIL = `It moves to the project's bin with its chat and files, and can be brought back for ${BIN_DAYS} days.`

/** What is said of a task that only its list has read so far. */
type ListSays = {
  /** Nothing on it can change, as in an archived project. */
  readOnly?: boolean
  canDelete?: boolean
}

/**
 * Everything that can be done to a task, as one list. Its footer, its row's
 * buttons, its right-click and its card on the Board all read this one, so
 * none of them offers something the others don't (Shell look, parts 2 and 13).
 *
 * `detail` is the task as opened. A row has it once the mouse has been on it
 * (`taskAhead`); until then the actions that need it, such as Move to project,
 * are left out. `asked` is drawn once beside the list or the record: the "are
 * you sure?" windows.
 */
export function useTaskActions() {
  const me = authenticatedRoute.useLoaderData().user
  const router = useRouter()
  const navigate = useNavigate()
  const teamId = useTeamId()
  const afterDelete = useAfterDelete()
  const { changeOf } = useTaskChange()
  const [run, busy] = useAsyncAction(getProjectErrorMessage)
  const [sure, setSure] = React.useState<{ what: "task" | "notes"; taskId: string; title: string } | null>(null)
  const [emptying, setEmptying] = React.useState(false)
  // A second click while the first is still being saved does nothing.
  const going = React.useRef(new Set<string>())

  function actionsOf(task: TaskCard, detail?: TaskDetail, list: ListSays = {}): RecordAction[] {
    const change = changeOf(task.id)
    const readOnly = detail ? detail.archived : Boolean(list.readOnly)
    const canDelete = detail ? detail.canDelete : Boolean(list.canDelete)
    const mine = task.assignee?.id === me.id
    const today = todayKey()

    const once = (tick: string, work: () => Promise<unknown>) => () => {
      const key = `${task.id}:${tick}`
      if (going.current.has(key)) return
      going.current.add(key)
      void work().finally(() => going.current.delete(key))
    }

    const actions: (RecordAction | false | null | undefined)[] = [
      // What waits on an answer from this person comes first, and can't be taken out of the footer.
      !readOnly &&
        task.waiting &&
        mine && {
          tick: "accept",
          label: "Accept task",
          short: "Accept",
          icon: CheckIcon,
          primary: true,
          pinned: true,
          act: once("accept", () => change(() => acceptProjectTask(task.id))),
        },
      !readOnly &&
        mine &&
        Boolean(task.assignedBy) &&
        task.assignedBy?.id !== me.id && {
          tick: "hand-back",
          label: "Hand back",
          icon: UndoIcon,
          pinned: task.waiting,
          view: (dropdown) => <HandBackView {...dropdown} task={task} change={change} />,
        },
      ...(!readOnly && detail?.canReview && task.review.waiting
        ? [
            {
              tick: "confirm",
              label: "Confirm",
              icon: ClipboardCheckIcon,
              primary: true,
              pinned: true,
              act: once("confirm", () => change(() => reviewProjectTask({ taskId: task.id, action: "confirm" }))),
            },
            {
              tick: "send-back",
              label: "Send back",
              icon: UndoIcon,
              pinned: true,
              view: (dropdown) => <SendBackView {...dropdown} task={task} change={change} />,
            } satisfies RecordAction,
          ]
        : []),
      ...(!readOnly && detail?.moreTime?.canAnswer
        ? [
            {
              tick: "more-time-yes",
              label: "Yes, move it",
              short: "Yes",
              icon: CalendarCheckIcon,
              primary: true,
              pinned: true,
              act: once("more-time-yes", () => change(() => answerMoreTaskTime({ taskId: task.id, answer: "yes" }))),
            },
            {
              tick: "more-time-no",
              label: "No, keep the date",
              short: "No",
              icon: XIcon,
              pinned: true,
              view: (dropdown) => (
                <KeepDateView {...dropdown} task={task} change={change} askedBy={detail.moreTime?.askedByName ?? "Whoever asked"} />
              ),
            } satisfies RecordAction,
          ]
        : []),
      !readOnly &&
        task.status !== "done" && {
          tick: "done",
          label: "Completed",
          icon: CheckIcon,
          act: once("done", () =>
            change(() => setStatus({ taskId: task.id, status: "done", stuckReason: null }), statusPatch("done"))
          ),
        },
      task.status === "done" &&
        Boolean(task.assignee) &&
        !mine &&
        detail &&
        !detail.thanked && {
          tick: "thanks",
          label: "Thanks",
          icon: HeartIcon,
          act: once("thanks", () => change(() => thankForProjectTask(task.id))),
        },
      !readOnly &&
        canDoToday(task, today) && {
          tick: "today",
          label: "Do today",
          icon: CalendarCheckIcon,
          act: once("today", async () => {
            // A new date drops the "Due by" time, as the server does.
            const ok = await change(() => saveTask({ taskId: task.id, dueDate: today }), { dueDate: today, dueAt: null })
            if (!ok) return
            const daysOff = await loadTeamDaysOff(teamId).catch(() => null)
            const note = dayOffNote(daysOff, today, task.assignee)
            if (note) toast.warning(note)
          }),
        },
      detail && {
        tick: "follow",
        label: detail.following ? "Stop following" : "Follow task",
        short: detail.following ? "Unfollow" : "Follow",
        icon: detail.following ? BellOffIcon : BellIcon,
        act: once("follow", () => change(() => followProjectTask(task.id, !detail.following))),
      },
      !readOnly &&
        duplicateAction(
          once("copy", async () => {
            let copyId = ""
            const ok = await run(async () => {
              copyId = (await duplicateProjectTask(task.id)).id
            })
            if (!ok) return
            await router.invalidate()
            await navigate({ to: ".", search: (previous: Record<string, unknown>) => ({ ...previous, task: copyId }) })
          })
        ),
      !readOnly &&
        detail && {
          tick: "move",
          label: "Move to project",
          short: "Move",
          icon: FolderInputIcon,
          refusal: detail.moveTargets.length ? null : "You're not on any other project.",
          view: (dropdown) => (
            <MoveView
              {...dropdown}
              detail={detail}
              move={async (projectId) => {
                const { pathname, search } = router.state.location
                const ok = await run(() => moveProjectTask(task.id, projectId))
                if (!ok) return false
                forgetTask(task.id)
                // Open on its old project's page, it has left that page, so the page follows it.
                if (pathname.startsWith(`/projects/${task.projectId}`) && (search as { task?: string }).task === task.id) {
                  void navigate({ to: "/projects/$projectId", params: { projectId }, search: { task: task.id } })
                } else await router.invalidate()
                return true
              }}
            />
          ),
        },
      !readOnly &&
        detail?.canAskForTime && {
          tick: "more-time",
          label: "Ask for more time",
          short: "More time",
          icon: CalendarClockIcon,
          view: (dropdown) => <AskTimeView {...dropdown} detail={detail} change={change} />,
        },
      !readOnly &&
        detail && {
          tick: "lock-notes",
          label: detail.task.notesLocked ? "Unlock the notes" : "Lock the notes",
          short: detail.task.notesLocked ? "Unlock" : "Lock",
          icon: detail.task.notesLocked ? LockOpenIcon : LockIcon,
          act: once("lock-notes", () =>
            change(() => saveTask({ taskId: task.id, notesLocked: !detail.task.notesLocked }))
          ),
        },
      !readOnly &&
        detail &&
        !detail.task.notesLocked &&
        !taskNotesAreEmpty(readTaskNotes(detail.task.notes)) && {
          tick: "delete-notes",
          label: "Delete the notes",
          short: "Delete notes",
          icon: EraserIcon,
          act: () => setSure({ what: "notes", taskId: task.id, title: task.title }),
        },
      detail && {
        tick: "versions",
        label: "Earlier versions",
        short: "Versions",
        icon: HistoryIcon,
        width: "20.4rem",
        view: (dropdown) => (
          <DropdownView
            title="Earlier versions"
            tip="The notes as they were before each edit, newest first. The last 20 are kept."
            back={dropdown.back}
            onLeave={dropdown.onLeave}
          >
            <NoteVersionsList taskId={task.id} readOnly={readOnly || detail.task.notesLocked} change={change} />
          </DropdownView>
        ),
      },
      !readOnly &&
        canDelete && {
          tick: "delete",
          label: "Delete task",
          short: "Delete",
          icon: Trash2Icon,
          destructive: true,
          act: () => setSure({ what: "task", taskId: task.id, title: task.title }),
        },
    ]
    return actions.filter((action) => Boolean(action)) as RecordAction[]
  }

  async function confirmed() {
    if (!sure) return
    const { what, taskId } = sure
    if (what === "notes") {
      const empty =
        emptyOpenNotes(taskId) ??
        (() => changeOf(taskId)(() => saveTask({ taskId, notes: emptyWrittenPageBody(), notesSession: crypto.randomUUID() })))
      setEmptying(true)
      const ok = await empty()
      setEmptying(false)
      if (ok) setSure(null)
      return
    }
    if (!(await run(() => deleteProjectTask(taskId)))) return
    setSure(null)
    forgetTask(taskId)
    await afterDelete(taskId)
  }

  const asked = (
    <ConfirmDialog
      open={Boolean(sure)}
      onOpenChange={(open) => (open ? undefined : setSure(null))}
      title={sure?.what === "notes" ? "Delete these notes?" : "Delete this task?"}
      description={
        sure?.what === "notes"
          ? "The notes are emptied for everyone on the task. They are kept in Earlier versions."
          : `"${sure?.title ?? ""}". ${DELETE_TASK_DETAIL}`
      }
      confirmLabel={sure?.what === "notes" ? "Delete notes" : "Delete task"}
      destructive
      loading={busy || emptying}
      onConfirm={() => void confirmed()}
    />
  )

  return { actionsOf, asked }
}
