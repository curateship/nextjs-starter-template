// @vitest-environment jsdom
import * as React from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { getFlowRun, type FlowRunDetail } from "@/lib/api/video/flow"

import { useRunChecks } from "./use-run-checks"

vi.mock("@/lib/api/video/flow", () => ({ getFlowRun: vi.fn() }))
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const check = vi.mocked(getFlowRun)
const wait = (ms: number) => React.act(() => vi.advanceTimersByTimeAsync(ms))

function Page({ onRun }: { onRun: (run: FlowRunDetail) => void }) {
  return useRunChecks("run-1", true, onRun) ? "lost" : "fine"
}

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

it("says nothing for two failed checks, speaks at the third, and stops once a check answers", async () => {
  const onRun = vi.fn()
  const box = document.createElement("div")
  const root = createRoot(box)
  check.mockRejectedValue(new Error("offline"))
  await React.act(async () => root.render(<Page onRun={onRun} />))
  await wait(6_000)
  expect(box.textContent).toBe("fine")
  await wait(3_000)
  expect(box.textContent).toBe("lost")
  const run = { id: "run-1" } as FlowRunDetail
  check.mockResolvedValue(run)
  await wait(3_000)
  expect(box.textContent).toBe("fine")
  expect(onRun).toHaveBeenCalledWith(run)
  await React.act(async () => root.unmount())
})
