// @vitest-environment jsdom
import { act, useState } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/components/settings/use-reported-save-status", () => ({ useReportedSaveStatus: () => vi.fn() }))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: vi.fn(), dismissErrorToast: vi.fn(), useErrorToast: vi.fn() }))
const settings = vi.hoisted(() => ({ load: vi.fn() }))
vi.mock("@/lib/api/dating/settings", () => ({ loadDatingSettings: settings.load }))
vi.mock("@/lib/api/dating/chats", async (original) => ({ ...(await original<object>()), loadGoogleCalendar: async () => ({ connected: false, available: false, email: "", lastError: "" }) }))
const moves = vi.hoisted(() => ({ setUpChatAppNow: vi.fn(async () => {}) }))
vi.mock("@/lib/api/dating/moves", async (original) => ({ ...(await original<object>()), ...moves }))

import { AppsToggles, DatingSettingsRows } from "@/components/dating/apps-menu"
import { LIKE_AT_ROW } from "@/components/dating/app-rules"
import { CHAT_APPS_TOGGLE } from "@/components/dating/chat-apps-toggle"
import { drawnDashboard, FACEBOOK, TINDER, WHATSAPP } from "@/components/dating/fixtures/drawn"
import { drawnDating, InDating } from "@/components/dating/fixtures/in-dating"
import { appRow } from "@/components/dating/settings-rows"
import { useDatingSettings } from "@/components/dating/use-dating-settings"
import { TabbedMenu } from "@/components/shared/notes/tabbed-menu"
import { DEFAULT_DATING_RULES, DEFAULT_DATING_YOU } from "@/lib/dating/settings"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

/**
 * The left ⋮'s Settings in the shell's real menu: an app opens in its place,
 * and a row with one field drops a small box of its own.
 */

const data = drawnDashboard({ apps: [TINDER, FACEBOOK], chatApps: [WHATSAPP] })
type Asked = { row: string; inside?: string }

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>

function Settings({ first }: { first: Asked | null }) {
  const [asked, setAsked] = useState(first)
  const [open, setOpen] = useState(true)
  const store = useDatingSettings()
  const onChanged = async () => {}
  return (
    <TabbedMenu
      flat
      label="Dating settings"
      open={open}
      onOpenChange={setOpen}
      tabs={[
        {
          value: "settings",
          label: "Settings",
          content: (
            <>
              <DatingSettingsRows data={data} store={store} onChanged={onChanged} />
              <AppsToggles data={data} store={store} onChanged={onChanged} onDeleted={vi.fn()} asked={asked} onAskedOpened={() => setAsked(null)} />
            </>
          ),
        },
      ]}
    />
  )
}

const mount = (first: Asked | null = null) =>
  act(async () =>
    root.render(
      <InDating dating={drawnDating({ data })}>
        <Settings first={first} />
      </InDating>
    )
  )

beforeEach(() => {
  window.localStorage.clear()
  settings.load.mockReset()
  settings.load.mockResolvedValue({
    you: { ...DEFAULT_DATING_YOU, spendCapDollars: 20, pauseSwipingAt: null, moveAtScore: 80 },
    rules: { tinder: DEFAULT_DATING_RULES, facebook: DEFAULT_DATING_RULES, whatsapp: DEFAULT_DATING_RULES },
  })
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

const boxes = () => [...document.querySelectorAll<HTMLElement>("[data-slot=popover-content]")]
/** The ⋮ itself, then the small box a row dropped. */
const menu = () => boxes()[0]
const small = () => boxes()[1]
/** Nothing above it is hidden, which is all a class can say here. */
const drawn = (element: Element): boolean => !element.closest(".hidden")
const buttons = () => [...(menu()?.querySelectorAll("button") ?? [])].filter(drawn)
const row = (name: string) => buttons().find((button) => button.textContent?.trim().startsWith(name))
const click = (name: string) => act(async () => row(name)!.click())
/** The name beside the one back arrow on show. */
const title = () => buttons().filter((button) => button.querySelector(".lucide-arrow-left")).map((button) => button.textContent?.trim())
const back = () => act(async () => buttons().find((button) => button.querySelector(".lucide-arrow-left"))!.click())
const escape = () => act(async () => void (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })))

describe("an app's settings in the left ⋮", () => {
  it("drops a small box for one field, with the app's settings still there, and Escape shuts one at a time", async () => {
    await mount()
    await click("Tinder")
    await click("Like at")
    expect(small().textContent).toContain("Like when the score is this or more")
    expect(title()).toEqual(["Tinder"])
    await escape()
    expect(small()).toBeUndefined()
    expect(title()).toEqual(["Tinder"])
    await escape()
    expect(title()).toEqual([])
    expect(row("Monthly AI cap")?.textContent).toBe("Monthly AI cap$20")
    await escape()
    expect(menu()).toBeUndefined()
  })

  it("goes back from an app to Settings with the arrow, and gives its row the keyboard", async () => {
    await mount()
    await click("Tinder")
    await back()
    expect(title()).toEqual([])
    expect(document.activeElement?.textContent).toContain("Tinder")
  })

  it("drops the one rule that was asked for, inside its app", async () => {
    await mount({ row: appRow("tinder"), inside: LIKE_AT_ROW })
    await act(async () => void (await vi.waitFor(() => expect(small()).toBeDefined())))
    expect(title()).toEqual(["Tinder"])
    expect(small().textContent).toContain("Like when the score is this or more")
  })

  it("opens a chat app, and unfolds Chat apps when that was asked for", async () => {
    await mount({ row: appRow("whatsapp") })
    expect(title()).toEqual(["WhatsApp"])
    expect(row("Number to give")).toBeDefined()
    act(() => root.unmount())
    root = createRoot(host)
    await mount()
    await click("Chat apps")
    expect(row("Zalo")).toBeUndefined()
    act(() => root.unmount())
    root = createRoot(host)
    await mount({ row: CHAT_APPS_TOGGLE })
    expect(row("Zalo")).toBeDefined()
    expect(title()).toEqual([])
  })

  it("lists each app once, and offers Set up for one not used yet", async () => {
    await mount()
    expect(buttons().filter((button) => button.textContent?.startsWith("WhatsApp"))).toHaveLength(1)
    expect(row("Move at score")?.textContent).toBe("Move at score80 or more")
    await click("Zalo")
    await click("Set up Zalo")
    expect(moves.setUpChatAppNow).toHaveBeenCalledWith("zalo")
  })

  it("keeps the two numbers' rows in place while they are read, and says when they could not be", async () => {
    settings.load.mockRejectedValue(new Error("no"))
    await mount()
    expect(row("Monthly AI cap")?.disabled).toBe(true)
    expect(row("Pause swiping at")?.disabled).toBe(true)
    expect(row("Move at score")?.disabled).toBe(true)
    expect(row("Retry") ?? row("Try again")).toBeDefined()
  })
})
