import * as React from "react"
import { getRouteApi, useNavigate, useRouter } from "@tanstack/react-router"
import { ListTodoIcon } from "lucide-react"

import { RecordFrame, EmptyRecord } from "@/components/crm/record-frame"
import { CommentsBox } from "@/components/project/notes/note-block-drawings"
import type { NoteComments } from "@/components/project/notes/note-setup"
import { useTaskActions } from "@/components/project/task-actions"
import { ChatThread } from "@/components/project/task-chat"
import { TaskDetails } from "@/components/project/task-details"
import { TaskLinkButton } from "@/components/project/task-link"
import { LiveTaskNotes } from "@/components/project/task-notes"
import { RecordFooter } from "@/components/shared/record-footer"
import { RecordNotice } from "@/components/shared/record-status"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { loadTask, saveTask, type TaskDetail } from "@/lib/api/project/tasks"
import { isOverdue } from "@/lib/project/dates"
import { shortDayLabel } from "@/lib/project/days"
import { PROJECT_ERRORS, getProjectErrorMessage } from "@/lib/project/errors"
import { readTaskNotes, taskNotesAreEmpty } from "@/lib/project/notes"
import { forgetTask, keepTask, keptTask } from "@/lib/project/opened-tasks"
import { LIMITS } from "@/lib/project/rules"
import { useOpenTaskLoad, useShownTask } from "@/lib/project/shown-changes"
import { taskStatus } from "@/lib/project/task-words"
import { usePeopleRoom } from "@/lib/project/use-people-room"
import { useProjectLive } from "@/lib/project/use-project-live"
import { useTaskChange } from "@/lib/project/use-task-change"
import { showErrorToast } from "@/lib/toast/error-toast"

const authenticatedRoute = getRouteApi("/_authenticated")

/**
 * The open task, on the right of the project page, My dashboard and the Team
 * dashboard, in the shell's one record shape (Shell look, parts 1 to 3): its
 * name and status dot in the header, Details, the notes as the panel's own
 * body with the comments in them, and a grey footer with everything that can
 * be done to it. Nothing opens without a click in the list but the first row,
 * which `useRememberedTask` picks.
 */
export function TaskSidePanel({
  taskId,
  onLoaded,
}: {
  taskId: string | undefined
  /** Once the task has loaded, which marks its chat read. */
  onLoaded?: (taskId: string) => void
}) {
  if (!taskId) {
    return <EmptyRecord title="Task" icon={<ListTodoIcon />} line="No tasks to show here." hideLabel="Hide the task" />
  }
  return <TaskView key={taskId} taskId={taskId} onLoaded={onLoaded} />
}

type Loaded =
  | { state: "loading" }
  | { state: "error"; message: string }
  | { state: "ready"; detail: TaskDetail }

/** Answers that no retry can change. */
const GONE = new Set<string>([PROJECT_ERRORS.taskNotFound, PROJECT_ERRORS.taskInBin])

/** Loads the task, and again whenever it or its chat changes. */
function TaskView({ taskId, onLoaded }: { taskId: string; onLoaded?: (taskId: string) => void }) {
  const navigate = useNavigate()
  const [loaded, setLoaded] = React.useState<Loaded>(() => {
    const kept = keptTask(taskId)
    return kept ? { state: "ready", detail: kept } : { state: "loading" }
  })
  const onLoadedRef = React.useRef(onLoaded)
  React.useEffect(() => {
    onLoadedRef.current = onLoaded
  }, [onLoaded])
  const firstLoad = React.useRef(true)

  // Several loads can be out at once, after quick changes. Each is drawn as it
  // arrives, unless one asked for later is already on screen.
  const asked = React.useRef(0)
  const drawn = React.useRef(0)
  const load = React.useCallback(async () => {
    const turn = ++asked.current
    let next: Loaded
    try {
      const detail = await loadTask(taskId)
      keepTask(taskId, detail)
      next = { state: "ready", detail }
    } catch (error) {
      forgetTask(taskId)
      next = { state: "error", message: getProjectErrorMessage(error) }
    }
    if (turn <= drawn.current) return
    drawn.current = turn
    setLoaded(next)
    if (next.state === "ready" && firstLoad.current) {
      firstLoad.current = false
      onLoadedRef.current?.(taskId)
    }
  }, [taskId])

  React.useEffect(() => {
    // Loads asked for before the panel closed on this task are never drawn.
    drawn.current = asked.current
    void load()
    return () => {
      drawn.current = Infinity
    }
  }, [load])
  useOpenTaskLoad(taskId, load)

  // Someone else's message, reaction or change to this task shows as it happens.
  useProjectLive(
    loaded.state === "ready" ? loaded.detail.task.projectId : undefined,
    (change) => change === `task:${taskId}`,
    () => void load()
  )

  if (loaded.state === "ready") return <TaskRecord detail={loaded.detail} reload={load} />
  return (
    <RecordFrame
      avatar={<ListTodoIcon />}
      title="Task"
      hideLabel="Hide the task"
      body={
        // A task opened for the first time shows nothing for the moment it takes
        // to arrive, with no spinner (Tyler, 26 Oct 2026).
        loaded.state === "loading" ? null : GONE.has(loaded.message) ? (
          // Trying again can't bring it back, so this offers the way out instead.
          <div className="grid justify-items-center gap-3 px-4 py-8 text-center">
            <p className="text-sm text-muted-foreground">
              {loaded.message === PROJECT_ERRORS.taskInBin ? loaded.message : "That task is gone or you can't see it."}
            </p>
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                void navigate({
                  to: ".",
                  search: (previous: Record<string, unknown>) => ({ ...previous, task: undefined }),
                })
              }
            >
              Close
            </Button>
          </div>
        ) : (
          <ErrorRow
            message={loaded.message}
            onRetry={() => {
              // Blank while it tries again, never a spinner.
              setLoaded({ state: "loading" })
              void load()
            }}
          />
        )
      }
    />
  )
}

/** The footer buttons before anybody changes them. What waits on an answer is always there. */
const FOOTER = ["done", "thanks"]

function TaskRecord({ detail: loadedDetail, reload }: { detail: TaskDetail; reload: () => Promise<void> }) {
  const me = authenticatedRoute.useLoaderData().user
  const router = useRouter()
  const task = useShownTask(loadedDetail.task)
  const detail = task === loadedDetail.task ? loadedDetail : { ...loadedDetail, task }
  const readOnly = detail.archived
  const { changeOf, busy } = useTaskChange()
  const change = changeOf(task.id)
  const { actionsOf, asked } = useTaskActions()

  return (
    <>
      <RecordFrame
        avatar={<ListTodoIcon />}
        title={task.title}
        status={taskStatus(task.status)}
        hideLabel="Hide the task"
        onRename={
          readOnly
            ? undefined
            : async (title) => {
                if (title.length > LIMITS.taskTitle) {
                  showErrorToast(`A task's title can be ${LIMITS.taskTitle} letters at most.`)
                  throw new Error("too long")
                }
                if (!(await change(() => saveTask({ taskId: task.id, title })))) throw new Error("refused")
              }
        }
        body={
          <>
            <TaskNotices detail={detail} myUserId={me.id} />
            <TaskDetails detail={detail} myUserId={me.id} change={change} busy={busy} />
            <TaskLinkButton taskId={task.id} link={detail.link} />
            <TaskNotesAndComments
              detail={detail}
              myUserId={me.id}
              change={change}
              refresh={async () => {
                void reload()
                await router.invalidate()
              }}
            />
          </>
        }
        footer={<RecordFooter kind="task" defaults={FOOTER} label="More for this task" actions={actionsOf(task, detail)} />}
      />
      {asked}
    </>
  )
}

/**
 * What turns the dot after the name orange, each with what somebody typed: the
 * six things Tyler picked on 1 Jan 2027. Anything else a task says is a line of
 * Details.
 */
function TaskNotices({ detail, myUserId }: { detail: TaskDetail; myUserId: string }) {
  const { task, moreTime } = detail
  return (
    <>
      {task.waiting && task.assignee?.id === myUserId ? (
        <RecordNotice>
          {task.assignedBy?.name ?? "Someone"} handed you this task. Accept it to take it on, or hand it back with a reason.
          {task.handoverNote ? <span>Note: {task.handoverNote}</span> : null}
        </RecordNotice>
      ) : null}
      {task.review.waiting && detail.canReview ? (
        <RecordNotice>
          Waiting for your review. It counts as Done. Confirm it, or send it back with what still needs doing.
        </RecordNotice>
      ) : null}
      {task.status === "stuck" ? <RecordNotice>Stuck{task.stuckReason ? `: ${task.stuckReason}` : "."}</RecordNotice> : null}
      {isOverdue(task.dueDate, task.status, task.dueAt) ? (
        <RecordNotice>Overdue. It was due {shortDayLabel(task.dueDate!)}.</RecordNotice>
      ) : null}
      {moreTime ? (
        <RecordNotice>
          {moreTime.askedByName} asks to move the due date{task.dueDate ? ` from ${shortDayLabel(task.dueDate)}` : ""} to{" "}
          {shortDayLabel(moreTime.day)}: {moreTime.reason}
          {moreTime.canAnswer ? null : <span>Waiting for {moreTime.answererName ?? "the site admin"} to answer.</span>}
        </RecordNotice>
      ) : null}
      {task.handedBack ? (
        <RecordNotice>
          {task.handedBack.byName} handed this back: {task.handedBack.reason}
        </RecordNotice>
      ) : null}
    </>
  )
}

/**
 * The notes, always open to write in, with the comments as a "/" block in
 * them (Tyler, 6 Nov 2026: "Make comments a block"). A drawn block says so
 * through `placed`; with none showing, the comments show under the notes
 * instead, once there are any or the notes take no block.
 */
function TaskNotesAndComments({
  detail,
  myUserId,
  change,
  refresh,
}: {
  detail: TaskDetail
  myUserId: string
  change: ReturnType<ReturnType<typeof useTaskChange>["changeOf"]>
  refresh: () => Promise<void>
}) {
  const { task } = detail
  const readOnly = detail.archived
  const room = usePeopleRoom()
  // Locked notes read only, for everyone, until they're unlocked from the footer (Tyler, 5 Nov 2026:
  // "add lock page for task too"). Locking or unlocking draws them again from what was saved.
  const notesReadOnly = readOnly || task.notesLocked
  const [commentBlocks, setCommentBlocks] = React.useState(0)
  const placeComments = React.useCallback(() => {
    setCommentBlocks((count) => count + 1)
    return () => setCommentBlocks((count) => count - 1)
  }, [])
  // A deleted message isn't one to count, so a chat holding only those is still empty.
  const commentCount = detail.comments.filter((message) => !message.deleted).length
  const comments: NoteComments = {
    count: commentCount,
    placed: placeComments,
    thread: (
      <ChatThread
        chat={{ taskId: task.id }}
        messages={detail.comments}
        people={detail.assignable}
        myUserId={myUserId}
        readOnly={readOnly}
        change={change}
        room={room}
        fileRoom={LIMITS.filesPerTask - detail.files.length}
        emptyText={`No comments yet.${readOnly ? "" : " Type @ to ask someone on the project about this task."}`}
        listClassName="max-h-96"
      />
    ),
  }
  // Not while a saved block is on its way to being drawn, so the box doesn't flash under the notes.
  const blockSaved = task.notes.includes('"noteComments"')
  const commentsBelow = commentBlocks === 0 && !blockSaved && (commentCount > 0 || (notesReadOnly && !readOnly))

  return (
    <>
      {readOnly && taskNotesAreEmpty(readTaskNotes(task.notes)) ? null : (
        <LiveTaskNotes
          key={String(task.notesLocked)}
          notes={task.notes}
          readOnly={notesReadOnly}
          onSave={(notes, notesSession) => change(() => saveTask({ taskId: task.id, notes, notesSession }))}
          task={{ id: task.id, links: detail.noteLinks, change, files: detail.files, link: detail.link, refresh, comments }}
        />
      )}
      {commentsBelow ? (
        <CommentsBox taskId={task.id} count={commentCount}>
          {comments.thread}
        </CommentsBox>
      ) : null}
    </>
  )
}
