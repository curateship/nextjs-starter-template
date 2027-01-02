import { beforeEach, describe, expect, it, vi } from "vitest"

const shell = vi.hoisted(() => ({ loadShellBootstrap: vi.fn(), loadBranding: vi.fn() }))
vi.mock("@/lib/api/shell", async (actual) => ({ ...(await actual<object>()), ...shell }))

import { Route as my } from "@/routes/my"
import { Route as listings } from "@/routes/my-listings"
import { Route as saved } from "@/routes/saved-listings"

/** The door of the front dashboards, and the four old addresses (task directory/52). */

const member = { id: "maya", role: "member", name: "Maya" }
const signedIn = (more: object = {}) =>
  shell.loadShellBootstrap.mockResolvedValue({ user: member, settings: { maintenance: { enabled: false } }, plan: {}, announcements: [], viewedBy: null, ...more })

/** What a route's own rules answer for an address: the redirect it throws, or nothing. */
async function answer(run: () => unknown) {
  try {
    await run()
    return null
  } catch (thrown) {
    return (thrown as { options: { to?: string; search?: object } }).options
  }
}
const location = (pathname: string, search: object = {}) => ({ pathname, search, href: pathname, publicHref: pathname })
const door = (path: string) => answer(() => (my.options.loader as (input: object) => unknown)({ location: location(path) }))
const before = (route: { options: { beforeLoad?: unknown } }, path: string, search: object) =>
  answer(() => (route.options.beforeLoad as (input: object) => unknown)({ location: location(path, search), search }))

beforeEach(() => void signedIn())

describe("the door of /my", () => {
  it("sends somebody signed out to sign in, and back to where they were going", async () => {
    signedIn({ user: null })
    expect(await door("/my/saved")).toMatchObject({ to: "/login", search: { redirect: "/my/saved" } })
  })

  it("shuts for everyone but an admin while the site is down for maintenance", async () => {
    const settings = { maintenance: { enabled: true } }
    signedIn({ settings })
    expect(await door("/my")).toMatchObject({ to: "/maintenance" })
    signedIn({ settings, user: { ...member, role: "admin" } })
    expect(await door("/my")).toBeNull()
  })

  it("opens Profile at the plan for a link with ?account=billing, from any page of it", async () => {
    expect(await before(my, "/my/saved", { account: "billing" })).toMatchObject({ to: "/my/profile", search: { account: "billing" } })
    expect(await before(my, "/my/profile", { account: "billing" })).toBeNull()
  })
})

describe("the old addresses", () => {
  it("keep what they carried", async () => {
    expect(await before(listings, "/my-listings", { applicants: "job-1" })).toMatchObject({
      to: "/my/business/jobs",
      search: { applicants: "job-1" },
    })
    expect(await before(listings, "/my-listings", { account: "billing" })).toMatchObject({ to: "/my/profile", search: { account: "billing" } })
    expect(await before(saved, "/saved-listings", {})).toMatchObject({ to: "/my/saved" })
  })
})
