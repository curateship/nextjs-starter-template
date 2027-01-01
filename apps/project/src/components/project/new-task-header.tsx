import * as React from "react"
import { useNavigate, useParams, useRouter } from "@tanstack/react-router"
import { Loader2Icon, PlusIcon } from "lucide-react"

import { type NewTaskStart, QuickNewTask } from "@/components/project/quick-new-task"
import { Button } from "@/components/ui/button"
import type { AppHeaderActionProps } from "@/lib/app-options"
import { loadNewTaskProjects, type NewTaskProject } from "@/lib/api/project/tasks"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useTaskAddress } from "@/lib/hooks/use-task-address"
import { getProjectErrorMessage } from "@/lib/project/errors"
import { lastProject, rememberProject } from "@/lib/project/new-task-project"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * New task in the signed-in header, on every page, so a task is written down
 * the moment it is thought of. On a dashboard with a task panel the new task opens
 * there; any other page stays as it is.
 */
export default function NewTaskHeader(_props: AppHeaderActionProps) {
  return (
    <NewTaskWithProjectPicker align="end">
      {(loading) => (
        <Button type="button" variant="outline" data-icon="inline-start" disabled={loading}>
          {loading ? <Loader2Icon className="size-4 animate-spin" /> : <PlusIcon className="size-4" />}
          New task
        </Button>
      )}
    </NewTaskWithProjectPicker>
  )
}

/** Where a New task starts: a heading's, a column's or a day's own values, and a project. */
export type NewTaskFrom = {
  start?: NewTaskStart
  projectId?: string
}

/**
 * The New task dropdown with a Project picker, for wherever no one project is
 * in view: the signed-in header and My dashboard. On a project's page it starts on that project; elsewhere, or on
 * an archived project, on the last project used (remembered in this browser).
 * The projects load on each opening, so one made a moment ago is offered.
 */
export function NewTaskWithProjectPicker({
  align,
  children,
  openAtOnce = false,
  onClosed,
  start: startsAs,
  projectId,
  teamId,
  tooltip,
  onCreated,
}: NewTaskFrom & {
  align: "start" | "end"
  /** The button, told while the projects load. */
  children: (loading: boolean) => React.ReactNode
  /** Opens as it appears, as from a right-click on empty space on My dashboard. */
  openAtOnce?: boolean
  /** Told when it shuts, or couldn't open. */
  onClosed?: () => void
  /**
   * Offers only this team's projects, as on the Team dashboard's Tasks tab.
   * Left out, the site admin is offered every team's.
   */
  teamId?: string
  /** The hover hint for an icon-only button, such as a Board column's "+". */
  tooltip?: string
  /** Told of the new task in place of opening it, as for a line of a meeting's notes. */
  onCreated?: (taskId: string) => void
}) {
  const here = useParams({ strict: false }).projectId
  const [projects, setProjects] = React.useState<NewTaskProject[] | null>(null)
  const [open, setOpen] = React.useState(false)
  const [run, loading] = useAsyncAction(getProjectErrorMessage)
  const openMade = useOpenMadeTask()

  async function start() {
    let found: NewTaskProject[] = []
    const ok = await run(async () => {
      found = (await loadNewTaskProjects(teamId)).projects
    })
    if (!ok) {
      onClosed?.()
      return
    }
    if (found.length === 0) {
      showErrorToast("There's no open project to put a task in yet. Make a project first.")
      onClosed?.()
      return
    }
    setProjects(found)
    setOpen(true)
  }

  // Once, as it appears. `start` is fresh each render, so the effect reads the latest.
  const startRef = React.useRef(start)
  React.useEffect(() => {
    startRef.current = start
  })
  const started = React.useRef(false)
  React.useEffect(() => {
    if (!openAtOnce || started.current) return
    started.current = true
    void startRef.current()
  }, [openAtOnce])

  // The list holds only open projects, so an archived one on screen falls through.
  const remembered = lastProject()
  const initial =
    projects?.find((project) => project.id === projectId)?.id ??
    projects?.find((project) => project.id === here)?.id ??
    projects?.find((project) => project.id === remembered)?.id ??
    projects?.[0]?.id ??
    ""

  return (
    <QuickNewTask
      projects={projects ?? []}
      initialProjectId={initial}
      start={startsAs}
      open={open}
      onOpenChange={(next) => {
        if (next) void start()
        else {
          setOpen(false)
          onClosed?.()
        }
      }}
      onCreated={(madeIn, taskId) => {
        rememberProject(madeIn)
        if (taskId) (onCreated ?? ((id) => openMade(madeIn, id)))(taskId)
      }}
      align={align}
      tooltip={tooltip}
    >
      {children(loading)}
    </QuickNewTask>
  )
}

/** Opens a task just made on the right of the dashboard on screen, where it has a task panel. */
function useOpenMadeTask() {
  const router = useRouter()
  const navigate = useNavigate()
  const taskAddress = useTaskAddress()
  return (projectId: string, taskId: string) => {
    const { pathname, search } = router.state.location
    const onProject = pathname === `/projects/${projectId}`
    if (onProject && (search as { section?: string }).section) {
      // Made from its Notes or Milestones, so the page goes to Tasks.
      void navigate({ to: "/projects/$projectId", params: { projectId }, search: { task: taskId } })
    } else if (onProject || /^\/(dashboard|team|teams\/[^/]+)\/?$/.test(pathname)) {
      taskAddress.open(taskId)
    }
  }
}
