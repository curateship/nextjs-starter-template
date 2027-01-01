import * as React from "react"
import { getRouteApi, useRouter } from "@tanstack/react-router"
import { Loader2Icon } from "lucide-react"

import { ProjectDot } from "@/components/project/task-bits"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { createProjectTask, createTasksFromLines, type NewTaskProject } from "@/lib/api/project/tasks"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { emptyWrittenPageBody } from "@/lib/pages/written-page-body"
import { getProjectErrorMessage } from "@/lib/project/errors"
import { moveNewTasks } from "@/lib/project/new-task-status"
import { linesToTitles } from "@/lib/project/paste-lines"
import { LIMITS, type TaskPriority, type TaskStatus } from "@/lib/project/rules"

const authenticatedRoute = getRouteApi("/_authenticated")
export const NOBODY = "nobody"

/** What a "+" already knows: its heading's, column's, row's or day's own values. */
export type NewTaskStart = {
  status?: TaskStatus
  priority?: TaskPriority
  due?: string | null
  /** A member's id or `NOBODY`. Left out, it is me when I'm on the project. */
  assignee?: string
  title?: string
}

/**
 * New task as a dropdown under its button (Tyler, 14 Oct 2026). Since 1 Jan
 * 2027 it asks for the project and the title only (Shell look, part 61): the
 * task opens on the right as soon as it is made, where everything else is set.
 * Enter in the title makes it. Several lines pasted into the title show as a
 * list, and one button makes them all.
 *
 * A "+" passes what it knows (`start`), so a task made under a heading, in a
 * Board column or on a day lands there. Stuck still asks why, because a task
 * can't be Stuck without a reason. Clicking away keeps the title typed.
 */
export function QuickNewTask({
  projects,
  initialProjectId,
  start = {},
  open,
  onOpenChange,
  onCreated,
  align = "end",
  tooltip,
  children,
}: {
  projects: NewTaskProject[]
  initialProjectId: string
  start?: NewTaskStart
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Told where the task went and its id. A pasted list makes several, so it has none. */
  onCreated: (projectId: string, taskId: string | null) => void
  align?: "start" | "end"
  /** The hover hint for an icon-only button. */
  tooltip?: string
  /** The button that opens it. */
  children: React.ReactNode
}) {
  const router = useRouter()
  const me = authenticatedRoute.useLoaderData().user
  const [projectId, setProjectId] = React.useState(initialProjectId)
  const project = projects.find((p) => p.id === projectId) ?? projects[0]
  const [title, setTitle] = React.useState(start.title ?? "")
  const [pasted, setPasted] = React.useState<string[] | null>(null)
  const [stuckReason, setStuckReason] = React.useState("")
  const [wrong, setWrong] = React.useState<{ box: "title" | "reason"; words: string } | null>(null)
  const [run, saving] = useAsyncAction(getProjectErrorMessage)
  const status = start.status ?? "todo"

  // Each opening starts on the project the caller chose, keeping any title typed before.
  const [wasOpen, setWasOpen] = React.useState(false)
  if (wasOpen !== open) {
    setWasOpen(open)
    if (open && initialProjectId !== projectId && projects.some((p) => p.id === initialProjectId)) setProjectId(initialProjectId)
  }

  function onPasteTitle(event: React.ClipboardEvent<HTMLInputElement>) {
    const lines = linesToTitles(event.clipboardData.getData("text"))
    if (lines.length < 2) return
    event.preventDefault()
    if (lines.length > LIMITS.tasksPerPaste) {
      setWrong({ box: "title", words: `That's ${lines.length} lines. Paste at most ${LIMITS.tasksPerPaste} at once, one task per line.` })
      return
    }
    setWrong(null)
    setPasted(lines)
  }

  async function create() {
    if (!project) return
    if (!pasted && !title.trim()) return setWrong({ box: "title", words: "Give the task a title." })
    // Checked first, so a refused Stuck never leaves a task made twice.
    if (status === "stuck" && !stuckReason.trim()) return setWrong({ box: "reason", words: "Say why it's stuck, so whoever handed it out knows." })
    const person = start.assignee ?? me.id
    const shared = {
      projectId: project.id,
      assigneeUserId: project.members.some((member) => member.userId === person) ? person : null,
      dueDate: start.due ?? null,
      handoverNote: null,
      priority: start.priority ?? ("normal" as const),
    }
    let ids: string[] = []
    const ok = await run(async () => {
      ids = pasted
        ? (await createTasksFromLines({ ...shared, titles: pasted })).ids
        : [(await createProjectTask({ ...shared, title, notes: emptyWrittenPageBody(), milestoneId: null })).id]
    })
    if (!ok) return
    await moveNewTasks(ids, status, stuckReason.trim())
    setTitle(start.title ?? "")
    setPasted(null)
    setStuckReason("")
    setWrong(null)
    onOpenChange(false)
    await router.invalidate()
    onCreated(project.id, pasted ? null : ids[0])
  }

  const problem = (box: "title" | "reason") =>
    wrong?.box === box ? (
      <p id={`quick-task-${box}-wrong`} role="alert" className="text-sm text-destructive">
        {wrong.words}
      </p>
    ) : null
  const marks = (box: "title" | "reason") => ({
    "aria-invalid": wrong?.box === box || undefined,
    "aria-describedby": wrong?.box === box ? `quick-task-${box}-wrong` : undefined,
  })

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      {tooltip ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <PopoverTrigger asChild>{children}</PopoverTrigger>
          </TooltipTrigger>
          <TooltipContent>{tooltip}</TooltipContent>
        </Tooltip>
      ) : (
        <PopoverTrigger asChild>{children}</PopoverTrigger>
      )}
      <PopoverContent align={align} collisionPadding={16} className="w-[20.4rem] p-3">
        <form
          className="grid gap-4"
          aria-label="New task"
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            void create()
          }}
        >
          {projects.length > 1 ? (
            <div className="grid gap-2">
              <Label htmlFor="quick-task-project">Project</Label>
              <Select value={project?.id} onValueChange={setProjectId}>
                <SelectTrigger id="quick-task-project" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {projects.map((option) => (
                    <SelectItem key={option.id} value={option.id}>
                      <ProjectDot color={option.color} />
                      {option.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}
          {pasted ? (
            <div className="grid gap-2">
              <p className="text-sm font-medium">{pasted.length} tasks, one per line</p>
              <ScrollArea viewportClassName="max-h-56">
                <ul className="grid gap-1 pr-3 text-sm">
                  {pasted.map((line, index) => (
                    <li key={index} className="break-words">
                      {line}
                    </li>
                  ))}
                </ul>
              </ScrollArea>
            </div>
          ) : (
            <div className="grid gap-2">
              <Label htmlFor="quick-task-title">Title</Label>
              <Input
                id="quick-task-title"
                autoFocus
                value={title}
                maxLength={LIMITS.taskTitle}
                placeholder="What needs doing?"
                {...marks("title")}
                onPaste={onPasteTitle}
                onChange={(event) => {
                  setTitle(event.target.value)
                  setWrong(null)
                }}
              />
              {problem("title")}
            </div>
          )}
          {status === "stuck" ? (
            <div className="grid gap-2">
              <Label htmlFor="quick-task-reason">Why is it stuck?</Label>
              <Input
                id="quick-task-reason"
                value={stuckReason}
                maxLength={LIMITS.reason}
                {...marks("reason")}
                onChange={(event) => {
                  setStuckReason(event.target.value)
                  setWrong(null)
                }}
              />
              {problem("reason")}
            </div>
          ) : null}
          <div className="flex items-center justify-end gap-2">
            {pasted ? (
              <Button type="button" variant="outline" disabled={saving} onClick={() => setPasted(null)}>
                Back to one task
              </Button>
            ) : null}
            <Button type="submit" disabled={saving}>
              {saving ? <Loader2Icon className="size-4 animate-spin" /> : null}
              {pasted ? `Create ${pasted.length} tasks` : "Create task"}
            </Button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  )
}
