// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const listNotificationPage = vi.fn()
const markAllNotificationsRead = vi.fn()
const markNotificationsSeen = vi.fn()

vi.mock("@tanstack/react-router", () => ({ useNavigate: () => vi.fn() }))
vi.mock("@/lib/hooks/use-notification-stream", () => ({
  useNotificationStream: () => undefined,
}))
vi.mock("@/lib/hooks/use-app-notification-details", () => ({
  useAppNotificationDetails: () => ({}),
}))
vi.mock("@/lib/api/notification", () => ({
  listNotificationPage: (...args: unknown[]) => listNotificationPage(...args),
  markAllNotificationsRead: () => markAllNotificationsRead(),
  markNotificationsSeen: () => markNotificationsSeen(),
  markNotificationRead: vi.fn(),
  countUnreadNotifications: vi.fn(),
  getNotificationErrorMessage: () => "Could not load notifications.",
}))

import { NotificationCenter } from "@/components/shell/sticky-header/notification-center"

const notice = {
  id: "notice-1",
  type: "announcement" as const,
  actor_name: null,
  actor_avatar_url: null,
  recipient_name: "Reader",
  feedback_id: null,
  feedback_message: null,
  announcement_id: "announcement-1",
  announcement_title: "Something happened",
  announcement_body: "A line about it",
  read_at: null as string | null,
  created_at: new Date().toISOString(),
}

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  // A stand-in server: the page it hands back reflects the write that landed
  // before it, which is the whole point of doing the two in order. Being seen
  // is what the bell's number counts; being read is what the tab counts.
  let seen = false
  let readAt: string | null = null
  listNotificationPage.mockImplementation(async () => ({
    notifications: [{ ...notice, read_at: readAt }],
    unread_count: readAt === null ? 1 : 0,
    unseen_count: seen || readAt !== null ? 0 : 1,
    next_cursor: null,
  }))
  markNotificationsSeen.mockImplementation(async () => {
    seen = true
    return { seenCount: 1, seenAt: new Date().toISOString() }
  })
  markAllNotificationsRead.mockImplementation(async () => {
    readAt = new Date().toISOString()
    return { notificationIds: [notice.id], readAt }
  })
})

afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.clearAllMocks()
})

const bell = () =>
  host.querySelector<HTMLButtonElement>('button[aria-label^="Open notif"]')!

/**
 * The Unread tab, whose own text is the whole assertion: the word, then the
 * count beside it when there is one. The count is a chip rather than brackets
 * since 4 Oct 2026, so "Unread1" is the tab reading one, and a bare "Unread"
 * is the tab reading none — the chip is left off at zero rather than printed
 * as a nought.
 */
const unreadTab = () =>
  document.querySelectorAll<HTMLElement>('[data-slot="tabs-trigger"]')[0]

/**
 * Tyler, 22 Sep 2026: opening the bell clears the red number and nothing else.
 * The notice stays unread, stays in the tray, and is cleared by clicking it or
 * by Mark all as read.
 */
it("clears the bell's red count without reading anything", async () => {
  await act(async () =>
    root.render(<NotificationCenter initialUnseenCount={1} />)
  )
  expect(bell().textContent).toContain("1")

  await act(async () => bell().click())
  await act(async () => undefined)

  expect(markNotificationsSeen).toHaveBeenCalledTimes(1)
  expect(markAllNotificationsRead).not.toHaveBeenCalled()
  expect(bell().textContent).not.toContain("1")
  expect(unreadTab().textContent).toBe("Unread1")
  expect(document.body.textContent).toContain("Something happened")

  // What makes an unread notice look unread: the row is tinted and carries the
  // red dot. There is no way to check this against the real app while every
  // notice in the inbox has been read, so it is checked here.
  const row = document.querySelector<HTMLElement>("div.relative.grid")!
  expect(row.className).toContain("bg-muted/50")
  expect(row.querySelector("span.bg-destructive")).not.toBeNull()
})

it("leaves the notice unread after the tray is shut and opened again", async () => {
  await act(async () =>
    root.render(<NotificationCenter initialUnseenCount={1} />)
  )

  await act(async () => bell().click())
  await act(async () => undefined)
  await act(async () => bell().click())
  await act(async () => bell().click())
  await act(async () => undefined)

  expect(markAllNotificationsRead).not.toHaveBeenCalled()
  expect(unreadTab().textContent).toBe("Unread1")
  expect(bell().textContent).not.toContain("1")
})

it("leaves a bell with nothing waiting alone", async () => {
  listNotificationPage.mockImplementation(async () => ({
    notifications: [{ ...notice, read_at: new Date().toISOString() }],
    unread_count: 0,
    unseen_count: 0,
    next_cursor: null,
  }))
  await act(async () =>
    root.render(<NotificationCenter initialUnseenCount={0} />)
  )

  await act(async () => bell().click())
  await act(async () => undefined)

  expect(markNotificationsSeen).not.toHaveBeenCalled()
  expect(markAllNotificationsRead).not.toHaveBeenCalled()
  expect(unreadTab().textContent).toBe("Unread")
})

/**
 * Mark all read is drawn only while something is unread. With nothing unread
 * it is gone, never greyed out, since a greyed-out button cannot say why.
 */
it("draws Mark all read only while something is unread", async () => {
  const markAll = () =>
    Array.from(document.querySelectorAll("button")).find((button) => button.textContent?.trim() === "Mark all read")

  await act(async () => root.render(<NotificationCenter initialUnseenCount={1} />))
  await act(async () => bell().click())
  await act(async () => undefined)
  expect(markAll()).toBeDefined()
  expect(markAll()!.disabled).toBe(false)

  await act(async () => markAll()!.click())
  expect(markAllNotificationsRead).toHaveBeenCalledTimes(1)
  expect(markAll()).toBeUndefined()
})
