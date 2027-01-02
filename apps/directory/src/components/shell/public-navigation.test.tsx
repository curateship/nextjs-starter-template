// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import type { AppOptions } from "@/lib/app-options"

const mocks = vi.hoisted(() => ({
  user: null as null | { id: string; name: string; email: string; role: string; avatarUrl: string },
  app: {} as AppOptions,
  navigate: vi.fn(),
  bell: null as null | { initialUnseenCount: number; onOpenBilling: () => void; onOpenFeedback: (id: string) => void },
}))
vi.mock("@/app/options", () => ({
  get appOptions() {
    return mocks.app
  },
}))
vi.mock("@tanstack/react-router", async (actual) => ({
  ...(await actual<typeof import("@tanstack/react-router")>()),
  useLocation: ({ select }: { select: (location: { pathname: string; href: string }) => string }) =>
    select({ pathname: "/events", href: "/events?when=today" }),
  useNavigate: () => mocks.navigate,
  Link: ({ to, search, children, ...props }: { to: string; search?: Record<string, string>; children: React.ReactNode }) => (
    <a {...props} href={search ? `${to}?${new URLSearchParams(search)}` : to}>
      {children}
    </a>
  ),
}))
vi.mock("@/lib/api/auth/auth", () => ({ loadCurrentUser: async () => mocks.user, logout: vi.fn() }))
vi.mock("@/lib/api/notification", () => ({ countUnreadNotifications: async () => ({ unread_count: 5, unseen_count: 3 }) }))
vi.mock("@/components/shell/sticky-header/notification-center", () => ({
  NotificationCenter: (props: NonNullable<typeof mocks.bell>) => {
    mocks.bell = props
    return <button aria-label="Bell" />
  },
}))

import { PublicNavigation } from "@/components/shell/public-navigation"
import { createDefaultPublicUserPanel } from "@/lib/pages/public-user-panel"

const maya = { id: "maya", name: "Maya", email: "maya@example.test", role: "member", avatarUrl: "" }
let host: HTMLDivElement
let root: ReturnType<typeof createRoot>
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  Object.assign(mocks, { user: maya, app: {}, bell: null })
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.clearAllMocks()
})

const saved = { id: "help", label: "Help", href: "/help", icon: "" }
async function draw() {
  await act(async () =>
    root.render(
      <PublicNavigation
        appName="Alpha"
        logo=""
        logoDark=""
        logoSize="standard"
        logoGap={0}
        menuFontSize={14}
        navigation={[]}
        sticky={false}
        menuAlignment="left"
        headerBorder
        widthStyle={undefined}
        blur="none"
        userPanel={{ ...createDefaultPublicUserPanel(), links: [saved] }}
        chromeBackground={undefined}
        showThemeToggle={false}
        headerActions={["user-panel"]}
        showSearch={false}
      />
    )
  )
  // The bell's file and the app's links each arrive a beat later.
  await act(async () => void (await new Promise((done) => setTimeout(done, 20))))
}
async function menu() {
  const photo = host.querySelector('[aria-label="Your account"]')!
  await act(async () => {
    photo.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0 }))
  })
  return [...document.querySelectorAll("[role=menuitem]")].map((item) => item.textContent)
}

it("is as it always was in an app that says nothing", async () => {
  await draw()
  expect(host.querySelector('[aria-label="Bell"]')).toBeNull()
  expect(await menu()).toEqual(["Help", "Dashboard", "Log out"])
})

it("draws the app's links in place of Dashboard, above the saved ones", async () => {
  mocks.app = {
    publicHeader: {
      accountLinks: async () => [
        { label: "My business", href: "/my/business" },
        { label: "My account", href: "/my" },
      ],
    },
  }
  await draw()
  expect(await menu()).toEqual(["My business", "My account", "Help", "Log out"])
})

it("keeps Dashboard when the app's links can't be had", async () => {
  mocks.app = { publicHeader: { accountLinks: () => Promise.reject(new Error("offline")) } }
  await draw()
  expect(await menu()).toEqual(["Help", "Dashboard", "Log out"])
})

it("has a bell with the count, and a page for the two notices that open a window elsewhere", async () => {
  mocks.app = { publicHeader: { bell: { feedbackHref: (id) => `/my?feedback=${id}` } } }
  await draw()
  await vi.waitFor(async () => {
    await act(async () => {})
    expect(mocks.bell?.initialUnseenCount).toBe(3)
  })
  mocks.bell!.onOpenBilling()
  mocks.bell!.onOpenFeedback("f1")
  expect(mocks.navigate.mock.calls).toEqual([[{ href: "/home?account=billing" }], [{ href: "/my?feedback=f1" }]])
})

it("has no bell and asks the app nothing for a visitor, and Sign in comes back to the page", async () => {
  const accountLinks = vi.fn()
  Object.assign(mocks, { user: null, app: { publicHeader: { bell: { feedbackHref: String }, accountLinks } } })
  await draw()
  expect(mocks.bell).toBeNull()
  expect(accountLinks).not.toHaveBeenCalled()
  const back = encodeURIComponent("/events?when=today")
  expect([...host.querySelectorAll("a")].map((link) => link.getAttribute("href"))).toEqual(
    expect.arrayContaining([`/login?redirect=${back}`, `/register?redirect=${back}`])
  )
})
