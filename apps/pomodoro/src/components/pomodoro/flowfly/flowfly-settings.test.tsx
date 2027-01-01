// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const api = vi.hoisted(() => ({ load: vi.fn(), save: vi.fn(), key: vi.fn(), saveKey: vi.fn(), status: vi.fn(), error: vi.fn(), said: vi.fn() }))

vi.mock("@/lib/api/pomodoro/app-settings", () => ({
  loadPomodoroSettings: api.load,
  savePomodoroSetting: api.save,
  getAppSettingsErrorMessage: () => "That setting did not save.",
}))
vi.mock("@/lib/api/pomodoro/admin-pixabay", () => ({
  loadPixabayKeyStatus: api.key,
  savePixabayKey: api.saveKey,
  getPixabayKeyErrorMessage: () => "The key did not save.",
}))
vi.mock("@/lib/api/pomodoro/admin-simulated", () => ({
  loadSimulatedMembers: api.status,
  getSimulatedErrorMessage: () => "That did not work.",
}))
vi.mock("@/components/pomodoro/admin-member-name", () => ({ forgetMadeUpIds: vi.fn() }))
vi.mock("@/components/settings/use-reported-save-status", () => ({ useReportedSaveStatus: () => api.said }))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: api.error, dismissErrorToast: () => undefined }))

import { FlowflySettingGroups, FlowflySettings } from "@/components/pomodoro/flowfly/flowfly-settings"
import { TabbedMenu } from "@/components/shared/notes/tabbed-menu"
import { TooltipProvider } from "@/components/ui/tooltip"
import { APP_SETTING_DEFAULTS, POMODORO_SETTINGS_TABS } from "@/lib/pomodoro/app-settings"

/** Flowfly's settings in the left ⋮, drawn for real with the server stubbed: what each row says, and what a change sends. */

let root: Root

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
  Element.prototype.scrollIntoView ??= () => undefined
  Element.prototype.hasPointerCapture ??= () => false
  for (const mock of Object.values(api)) mock.mockReset()
  api.load.mockResolvedValue({
    settings: structuredClone(APP_SETTING_DEFAULTS),
    catalog: { sounds: [{ key: "rain", label: "Rain", locked: false }], themes: [{ key: "lofi", label: "Lofi girl", locked: false }, { key: "gold", label: "Gold", locked: true }] },
  })
  api.save.mockResolvedValue(undefined)
  api.key.mockResolvedValue({ configured: false, maskedTail: null, unreadable: false })
  api.status.mockResolvedValue({ made: 12, target: 130, making: false, focusingNow: 3, leaving: 0, fade: null })
})
afterEach(async () => {
  await act(async () => root.unmount())
  document.body.replaceChildren()
})

async function open(ask: string | null = null) {
  const host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
  await act(async () => {
    root.render(
      <TooltipProvider>
        <TabbedMenu
          flat
          label="Flowfly settings"
          open
          onOpenChange={() => undefined}
          tabs={[{ value: "settings", label: "Settings", content: <><FlowflySettings ask={ask} /><FlowflySettingGroups ask={ask} /></> }]}
        />
      </TooltipProvider>
    )
  })
}
const row = (name: string) => [...document.querySelectorAll("button")].find((button) => button.textContent?.startsWith(name))!
const text = () => document.body.textContent ?? ""
async function pick(name: string, answer: string) {
  await act(async () => {
    row(name).dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }))
  })
  const item = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((option) => option.textContent?.startsWith(answer))!
  await act(async () => item.click())
}

describe("Flowfly's settings in the left ⋮", () => {
  it("has a row for everything the eleven pages held", async () => {
    await open()
    for (const name of [
      "Pause new rooms", "Pause all chat", "Break background", "Break message", "Notion timer", "AI generation", "Pixabay key", "Seasons", "Made-up members",
      "Shuffle", "Default sound", "Default background",
      "Check first shares", "Shares a day", "AI names and tags", "Pixabay links a day",
      "Limit room size", "Weekly rooms a host", "Invites a room",
      "Blocked words", "A message with one", "Messages a minute",
      "Focus", "Short break", "Long break", "Long break after", "Daily goal",
    ])
      expect(row(name), name).toBeTruthy()
  })

  it("saves a pick at once and shows it", async () => {
    await open()
    expect(row("Pause new rooms").textContent).toContain("Off")
    await pick("Pause new rooms", "On")
    expect(api.save).toHaveBeenCalledWith("safety.pause", { newRooms: true, chat: false })
    expect(row("Pause new rooms").textContent).toContain("On")
  })

  it("puts a refused change back and says why", async () => {
    api.save.mockRejectedValue(new Error("no"))
    await open()
    const before = row("Notion timer").textContent
    await pick("Notion timer", "Off")
    expect(api.error).toHaveBeenCalledWith("That setting did not save.")
    expect(row("Notion timer").textContent).toBe(before)
  })

  it("offers only free backgrounds", async () => {
    await open()
    await act(async () => {
      row("Break background").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }))
    })
    const options = [...document.querySelectorAll('[role="menuitem"]')].map((item) => item.textContent)
    expect(options).toContain("Lofi girl")
    expect(options).not.toContain("Gold")
  })

  it("opens on Made-up members when a link asks for it", async () => {
    await open(POMODORO_SETTINGS_TABS.madeUpMembers)
    expect(text()).toContain("12 made, 3 focusing now")
    for (const name of ["Pause everything", "How many", "Hours a day", "Real members above", "Fade after", "Visit real rooms", "Visit after", "Style brief", "Never say", "Chat limit a day"])
      expect(row(name), name).toBeTruthy()
    // The stored cents, said in dollars.
    expect(row("Chat limit a day").textContent).toContain("$0.50")
  })
})
