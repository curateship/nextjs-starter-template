// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { useSaveRetry } from "@/components/content-app/use-save-retry"

let root: Root
let retry: ReturnType<typeof useSaveRetry>
const save = vi.fn()

function Editor() {
  const value = useSaveRetry(save)
  return <button ref={() => void (retry = value)} />
}

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
beforeEach(() => {
  vi.useFakeTimers()
  save.mockClear()
  root = createRoot(document.createElement("div"))
  act(() => root.render(<Editor />))
})
afterEach(() => {
  act(() => root.unmount())
  vi.useRealTimers()
})

describe("useSaveRetry", () => {
  it("tries after 5 seconds, then 15, then every minute", () => {
    for (const [index, wait] of [5_000, 15_000, 60_000, 60_000].entries()) {
      retry.failed()
      vi.advanceTimersByTime(wait - 1)
      expect(save).toHaveBeenCalledTimes(index)
      vi.advanceTimersByTime(1)
      expect(save).toHaveBeenCalledTimes(index + 1)
    }
  })

  it("tries at once when the connection returns, and only while a save waits", () => {
    window.dispatchEvent(new Event("online"))
    expect(save).not.toHaveBeenCalled()
    retry.failed()
    window.dispatchEvent(new Event("online"))
    expect(save).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(60_000)
    expect(save).toHaveBeenCalledTimes(1)
  })

  it("stops once a save went through, and once the editor has closed", () => {
    retry.failed()
    retry.settled()
    vi.advanceTimersByTime(60_000)
    retry.failed()
    act(() => root.unmount())
    retry.failed()
    vi.advanceTimersByTime(60_000)
    expect(save).not.toHaveBeenCalled()
  })
})
