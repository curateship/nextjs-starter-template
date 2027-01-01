import { acceptTasks, type TaskCard } from "@/lib/api/project/tasks"
import { showErrorToast } from "@/lib/toast/error-toast"

/** Each waiting task is accepted on its own; one that changed hands is refused alone and named. */
export async function acceptEach(run: (work: () => Promise<unknown>) => Promise<boolean>, tasks: TaskCard[]) {
  let result = { accepted: [] as string[], refused: [] as { title: string; reason: string }[] }
  const ok = await run(async () => {
    result = await acceptTasks(tasks.map((task) => task.id))
  })
  if (ok && result.refused.length) {
    const first = result.refused[0]
    showErrorToast(
      `${result.accepted.length} accepted, ${result.refused.length} refused. ${first.title ? `"${first.title}": ` : ""}${first.reason}`
    )
  }
  return ok
}
