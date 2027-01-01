import { createFileRoute } from "@tanstack/react-router"

import { TasksPage } from "@/components/pomodoro/tasks-page"

/** Today's task plan; every finished focus with a task picked counts on it. */
export const Route = createFileRoute("/_pomodoro/tasks")({
  // The tag filter lives in the address, so a reload or Back keeps it.
  validateSearch: (search: Record<string, unknown>): { tag?: string } => ({
    tag: typeof search.tag === "string" && search.tag ? search.tag : undefined,
  }),
  head: () => ({ meta: [{ title: "Tasks - Flowfly" }] }),
  component: TasksRoute,
})

function TasksRoute() {
  const { tag } = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <TasksPage
      tag={tag ?? null}
      onTagChange={(next) => void navigate({ search: next ? { tag: next } : {}, replace: true })}
    />
  )
}
