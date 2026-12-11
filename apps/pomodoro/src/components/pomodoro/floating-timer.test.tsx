// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const pomodoro = vi.hoisted(() => ({
  timer: { mode: "short", running: true, durationMinutes: 5 },
  remainingSeconds: 294,
  onBreak: true,
  selectedTask: null,
  toggleTimer: vi.fn(),
  skipBreak: vi.fn(),
}))

vi.mock("@/lib/pomodoro/use-pomodoro", () => ({ usePomodoro: () => pomodoro }))
vi.mock("@/lib/pomodoro/break-look", () => ({
  useShownBackground: () => ({ background: null, fallBackToDefault: () => {} }),
}))
vi.mock("@/lib/pomodoro/floating-timer-setting", () => ({
  useFloatingTimerEnabled: () => false,
}))
vi.mock("@/components/pomodoro/scene-backdrop", () => ({ SceneBackdrop: () => null }))
vi.mock("@/components/pomodoro/flowfly/flowfly-logo", () => ({ RingFirefly: () => null }))
vi.mock("@/components/pomodoro/fonts", () => ({ loadPomodoroFonts: () => {} }))

import { FloatingTimerHost, openFloatingTimer } from "@/components/pomodoro/floating-timer"

/** A stand-in for Chrome's floating window: its own document, closable. */
function fakeWindow() {
  const doc = document.implementation.createHTMLDocument("")
  const handlers: Array<() => void> = []
  return {
    document: doc,
    focus: () => {},
    addEventListener: (_: string, handler: () => void) => handlers.push(handler),
    close: () => handlers.forEach((handler) => handler()),
  }
}

let root: Root
let floating: ReturnType<typeof fakeWindow>

async function openOn(mode: "focus" | "short" | "long", running = true) {
  pomodoro.timer.mode = mode
  pomodoro.timer.running = running
  pomodoro.onBreak = mode !== "focus"
  await act(async () => {
    root.render(<FloatingTimerHost />)
  })
  await act(async () => {
    await openFloatingTimer()
  })
}

const buttons = () =>
  Array.from(floating.document.body.querySelectorAll("button")).map((b) =>
    b.textContent?.trim()
  )

describe("the floating window's buttons", () => {
  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    floating = fakeWindow()
    window.documentPictureInPicture = {
      requestWindow: async () => floating as unknown as Window,
      window: null,
    }
    pomodoro.toggleTimer.mockClear()
    pomodoro.skipBreak.mockClear()
    const host = document.createElement("div")
    document.body.appendChild(host)
    root = createRoot(host)
  })
  afterEach(() => {
    act(() => floating.close())
    act(() => root.unmount())
    document.body.replaceChildren()
  })

  it("shows Skip break beside Pause on a short break, and it skips the break", async () => {
    await openOn("short")
    expect(buttons()).toEqual(["Pause", "Skip break"])
    const skip = Array.from(floating.document.body.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Skip break"
    )!
    await act(async () => skip.click())
    expect(pomodoro.skipBreak).toHaveBeenCalledTimes(1)
    expect(pomodoro.toggleTimer).not.toHaveBeenCalled()
  })

  it("shows Skip break beside Start on a paused long break", async () => {
    await openOn("long", false)
    expect(buttons()).toEqual(["Start", "Skip break"])
  })

  it("keeps one button during a focus", async () => {
    await openOn("focus")
    expect(buttons()).toEqual(["Pause"])
  })
})
