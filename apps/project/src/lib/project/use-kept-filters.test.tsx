// @vitest-environment jsdom
import * as React from "react"
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { NO_TASK_FILTERS, readTaskFilters, type TaskFilters } from "@/lib/project/task-filters"
import { readTeamSearch } from "@/lib/project/team-route"
import { useKeptFilters } from "@/lib/project/use-kept-filters"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
vi.mock("@tanstack/react-router", () => ({ getRouteApi: () => ({ useLoaderData: () => ({ user: { id: "me" } }) }) }))
vi.mock("@/lib/api/project/checkins", () => ({}))
vi.mock("@/lib/api/project/meetings", () => ({}))
vi.mock("@/lib/api/project/teams", () => ({}))

let root: ReturnType<typeof createRoot>
const list = { set: (_patch: Partial<TaskFilters>) => undefined as void }
const onFilters = vi.fn()
function List({ search }: { search: Record<string, unknown> }) {
  const set = useKeptFilters({ storageKey: "list", filters: readTaskFilters(search), onFilters })
  React.useEffect(() => void (list.set = set))
  return null
}
/** Arrives on the list with this in the address. */
async function arrive(search: Record<string, unknown>) {
  root = createRoot(document.createElement("div"))
  await act(async () => root.render(<List search={search} />))
  await act(async () => void (await vi.advanceTimersByTimeAsync(10)))
}
beforeEach(() => {
  vi.useFakeTimers()
  localStorage.clear()
  onFilters.mockClear()
})
afterEach(() => {
  act(() => root.unmount())
  vi.useRealTimers()
})

it("brings the filters back on a bare address, and never the words searched for", async () => {
  await arrive({})
  list.set({ status: "stuck", q: "logo" } as Partial<TaskFilters>)
  act(() => root.unmount())
  onFilters.mockClear()

  await arrive({})
  expect(onFilters).toHaveBeenCalledExactlyOnceWith({ ...NO_TASK_FILTERS, ...readTaskFilters({ status: "stuck" }) })
})

it("leaves a link that carries its own filter alone", async () => {
  await arrive({})
  list.set({ status: "stuck" } as Partial<TaskFilters>)
  act(() => root.unmount())
  onFilters.mockClear()

  await arrive({ due: "overdue" })
  expect(onFilters).not.toHaveBeenCalled()
})

it("opens one thing beside the task: a meeting needs its date, and wins over a teammate", () => {
  const id = "0d47d1be-22e2-4b99-a555-cc2db2950c16"
  const at = "2027-01-01T20:00:00.000Z"
  expect(readTeamSearch({ meeting: id, at, teammate: id })).toMatchObject({ meeting: id, at })
  expect(readTeamSearch({ meeting: id, at, teammate: id })).not.toHaveProperty("teammate")
  expect(readTeamSearch({ meeting: id })).not.toHaveProperty("meeting")
  expect(readTeamSearch({ teammate: id })).toMatchObject({ teammate: id })
  expect(readTeamSearch({ teammate: "<script>" })).not.toHaveProperty("teammate")
})
