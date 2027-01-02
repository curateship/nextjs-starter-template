// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, expect, it, vi } from "vitest"

const invalidate = vi.hoisted(() => vi.fn(async () => undefined))
vi.mock("@tanstack/react-router", async (actual) => ({
  ...(await actual<object>()),
  useRouter: () => ({ invalidate }),
  useNavigate: () => vi.fn(),
  useLocation: () => "/my/business",
  Outlet: () => null,
  Link: ({ to, search, children, ...rest }: { to: string; search?: Record<string, string>; children: React.ReactNode }) => (
    <a {...rest} href={`${to}?${new URLSearchParams(search)}`}>
      {children}
    </a>
  ),
}))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: vi.fn(), dismissErrorToast: vi.fn() }))
vi.mock("@/components/directory/listing-views-panel", () => ({ ListingViewsPanel: () => null }))
vi.mock("@/lib/api/my-dashboard/owner", () => ({
  getOwnerDeskErrorMessage: String,
  sayMyPageIsRight: vi.fn(),
  setMessageAnswered: vi.fn(),
  setMyListingClosed: vi.fn(),
  askTheAdmin: vi.fn(),
  takeBackMyQuestion: vi.fn(),
  setSpotWait: vi.fn(),
  loadReceipt: vi.fn(),
  checkCodeOfAnyDeal: vi.fn(),
}))

import { AnyCodeCard } from "@/components/my-dashboard/any-code-card"
import { BusinessContext, BusinessLayout } from "@/components/my-dashboard/business-layout"
import { BusinessOverview } from "@/components/my-dashboard/business-pages"
import { AskTheAdmin, PastChanges, SayClosed } from "@/components/my-dashboard/listing-extras"
import { OwnerInbox } from "@/components/my-dashboard/owner-inbox"
import { PurchasesCard } from "@/components/my-dashboard/purchases-card"
import { SiteDashboard } from "@/components/my-dashboard/site-dashboard"
import { SpotsOnSale } from "@/components/my-dashboard/spots-on-sale"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { OwnedListing } from "@/lib/api/directory/claims"
import {
  askTheAdmin,
  checkCodeOfAnyDeal,
  loadReceipt,
  type PromoteData,
  type Purchase,
  sayMyPageIsRight,
  setMessageAnswered,
  setMyListingClosed,
  setSpotWait,
} from "@/lib/api/my-dashboard/owner"
import { blankListingHours } from "@/lib/directory/listing-details"
import type { BusinessData } from "@/lib/my-dashboard/business"
import type { InboxItem, PastChange } from "@/lib/my-dashboard/desk"
import type { BusinessSearch } from "@/lib/my-dashboard/entries"

/** The owner's own pages of the business dashboard (task directory/52, Stage 4). */

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
const host = document.createElement("div")
document.body.append(host)
let root = createRoot(host)
afterEach(async () => {
  await act(async () => root.unmount())
  root = createRoot(host)
  vi.clearAllMocks()
})
const draw = (node: React.ReactNode) => act(async () => root.render(<TooltipProvider>{node}</TooltipProvider>))
const named = (each: Element) => each.getAttribute("aria-label") ?? each.textContent?.trim()
const button = (name: string) => [...document.querySelectorAll("button")].filter((each) => named(each) === name).at(-1)
const click = (name: string) => act(async () => button(name)!.click())
const links = () => [...host.querySelectorAll("a")].map((each) => [named(each), each.getAttribute("href")])
const type = (box: HTMLInputElement | HTMLTextAreaElement, value: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(box), "value")!.set!.call(box, value)
    box.dispatchEvent(new Event("input", { bubbles: true }))
  })

const listing = (listingId: string, title: string) =>
  ({
    claimId: listingId,
    listingId,
    title,
    slug: listingId,
    siteId: "alpha",
    siteName: "Alpha",
    siteUrl: "https://alpha.test",
    status: "published",
    featuredImage: "",
    hours: { ...blankListingHours(), monday: { open: "09:00", close: "17:00" } },
    pendingChanges: null,
    changeRefused: null,
    rank: null,
    awards: { entry: null, open: [] },
    featured: { active: false, endsAt: null, monthly: null },
  }) as unknown as OwnedListing
const [bar, diner] = [listing("bar", "The Bar"), listing("diner", "The Diner")]
const message: InboxItem = {
  id: "message:m1",
  kind: "message",
  listingId: "bar",
  about: "The Bar",
  opens: null,
  name: "Sam",
  email: "sam@x.test",
  text: "Open Monday?",
  at: new Date(),
  open: true,
  message: { id: "m1", emailFailed: true },
}
const data = (desk: object = {}) =>
  ({
    listings: [bar, diner],
    deals: { deals: {}, sites: { alpha: { dealsOn: true } } },
    events: { events: {}, sites: {} },
    jobs: { jobs: {}, sites: {} },
    properties: { properties: {}, sites: {}, mayPost: [] },
    people: { pages: [], claimable: [] },
    desk: { inbox: [], reports: [], saidClosed: [], changes: [], questions: [], endingSpots: [], numbers: {}, timeZone: "America/Toronto", help: false, words: { title: "", intro: "" }, ...desk },
  }) as unknown as BusinessData
const overview = (search: BusinessSearch, picked: OwnedListing | null, desk: object = {}) =>
  draw(
    <BusinessContext.Provider value={{ data: data(desk), listing: picked, search }}>
      <BusinessOverview />
    </BusinessContext.Provider>
  )

it("asks about the picked listing, or about all of them with each one's name", async () => {
  await overview({}, diner)
  expect(links()).toEqual([["Add a photo: Your listing has no photo", "/my/business/listing?listing=diner"]])
  await overview({ listing: "all" }, null, { inbox: [message] })
  expect(links()).toEqual([
    ["See messages: 1 message to answer", "/my/business/messages?listing=bar"],
    ["Add a photo: Your listing has no photo", "/my/business/listing?listing=bar"],
    ["Add a photo: Your listing has no photo", "/my/business/listing?listing=diner"],
  ])
  expect(host.textContent).toContain("The Bar")
  expect(host.textContent).toContain("The Diner")
})

it("sends a visitor's report back to the admin from its row", async () => {
  await overview({}, bar, { reports: [{ id: "r1", listingId: "bar", reason: "wrong_hours", note: "Shut on Monday", at: new Date() }] })
  expect(host.textContent).toContain("They wrote: Shut on Monday")
  await click("The page is right: A visitor says your opening hours are wrong")
  expect(sayMyPageIsRight).toHaveBeenCalledWith("r1")
  expect(invalidate).toHaveBeenCalled()
})

it("has All listings in the picker, and then only the pages about every listing", async () => {
  await draw(<BusinessLayout data={data()} search={{ listing: "all" }} siteName="Alpha" />)
  expect(button("All listings. Pick another listing")).toBeDefined()
  const nav = links().filter(([, href]) => href!.startsWith("/my/business"))
  expect(new Set(nav.map(([name]) => name))).toEqual(new Set(["Overview", "Messages"]))
  expect(nav.every(([, href]) => href!.endsWith("listing=all"))).toBe(true)
})

it("counts the messages to answer and the new applicants in the left list, for the picked listing", async () => {
  const applicant = { ...message, id: "applicant:a1", kind: "applicant", opens: { search: "applicants", id: "cook" }, message: null } as unknown as InboxItem
  const inbox = [message, { ...message, id: "message:m2", open: false }, { ...message, id: "message:m3", listingId: "diner" }, applicant]
  const jobs = { jobs: { bar: [{ id: "cook" }] }, sites: {} } as unknown as BusinessData["jobs"]
  const counts = () => links().flatMap(([name]) => (/\d/.test(name!) ? [name] : []))
  await draw(<BusinessLayout data={{ ...data({ inbox }), jobs }} search={{ listing: "bar" }} siteName="Alpha" />)
  expect(new Set(counts())).toEqual(new Set(["Messages1 to answer", "Jobs1 new"]))
  await draw(<BusinessLayout data={{ ...data({ inbox }), jobs }} search={{ listing: "all" }} siteName="Alpha" />)
  expect(new Set(counts())).toEqual(new Set(["Messages2 to answer"]))
  await draw(<OwnerInbox items={inbox} />)
  expect(host.textContent).toContain("2 to answer.")
})

it("has Help once the admin wrote it, and the admin's words over the business's name", async () => {
  await draw(<BusinessLayout data={data({ help: true, words: { title: "Your place here", intro: "Keep it fresh." } })} search={{ listing: "bar" }} siteName="Alpha" />)
  expect(links().map(([name]) => name)).toContain("Help")
  expect(host.querySelector("h1")!.textContent).toContain("The Bar")
  expect(host.textContent).toContain("Your place here")
  expect(host.textContent).toContain("Keep it fresh.")
  expect(host.textContent).not.toContain("Your business on Alpha.")
})

it("lists the admin's dashboards with the waiting ones first, and leaves off a number that has always been none", async () => {
  const none = { now: 0, before: 0 }
  const summary = {
    siteName: "Alpha",
    needs: { listings: 0, events: 0, jobs: 3, posts: 0, realEstate: 0, people: 0, cityTracker: 1, newsletters: 0 },
    numbers: { views: none, members: none, signUps: { now: 0, before: 2 }, codes: none, applications: none, enquiries: none, subscribers: none, messages: none },
  }
  await draw(<SiteDashboard summary={summary} />)
  const opens = links().filter(([name]) => name!.startsWith("Open ") && name !== "Open admin")
  expect(opens.slice(0, 3)).toEqual([
    ["Open Jobs", "/admin/jobs?tab=waiting"],
    ["Open City tracker", "/admin/city-tracker?tab=needs"],
    ["Open Listings", "/admin/listings?"],
  ])
  expect(opens).toHaveLength(8)
  expect([...host.querySelectorAll("dt")].map((each) => each.textContent)).toEqual(["Page views", "New members", "Event sign-ups"])
  expect(host.textContent).toContain("In 30 days, down from 2")
})

it("replies by email, marks a message answered, and opens the applicants of a job", async () => {
  const applicant: InboxItem = { ...message, id: "applicant:a", kind: "applicant", about: "Cook", name: "Kim", email: "kim@x.test", opens: { search: "applicants", id: "job-1" }, message: null }
  await draw(<OwnerInbox items={[message, applicant]} />)
  expect(links()).toEqual([
    ["Reply by email to Sam", "mailto:sam%40x.test?subject=The%20Bar"],
    ["Reply by email to Kim", "mailto:kim%40x.test?subject=Cook"],
    ["See applicants for Cook", "/my/business/jobs?listing=bar&applicants=job-1"],
  ])
  expect(host.textContent).toContain("this is the only copy")
  await click("Mark as answered: Sam")
  expect(setMessageAnswered).toHaveBeenCalledWith("m1", true)
})

it("opens the messages on twenty", async () => {
  await draw(<OwnerInbox items={Array.from({ length: 25 }, (_, index) => ({ ...message, id: `m${index}` }))} />)
  const rows = () => host.querySelectorAll('a[href^="mailto"]').length
  expect(rows()).toBe(20)
  await click("Show all 25")
  expect(rows()).toBe(25)
})

it("checks a code against every deal, and uses it only on a second click", async () => {
  const claim = { name: "Ana", email: "ana@x.test", code: "K7QX-P2MD", usedAt: null }
  vi.mocked(checkCodeOfAnyDeal).mockResolvedValueOnce({ state: "good", deal: "Free cookie", claim, justUsed: false })
  await draw(<AnyCodeCard />)
  await click("Check code")
  expect(checkCodeOfAnyDeal).not.toHaveBeenCalled()
  await type(host.querySelector("input")!, "k7qx p2md")
  await click("Check code")
  expect(checkCodeOfAnyDeal).toHaveBeenCalledWith("k7qx p2md", false)
  expect(host.textContent).toContain("Good to use.")
  expect(host.textContent).toContain("Free cookie")
  vi.mocked(checkCodeOfAnyDeal).mockResolvedValueOnce({ state: "used", deal: "Free cookie", claim: { ...claim, usedAt: new Date() }, justUsed: true })
  await click("Mark used")
  expect(checkCodeOfAnyDeal).toHaveBeenLastCalledWith("k7qx p2md", true)
  expect(host.textContent).toContain("Used, and that is it done.")
  expect(button("Mark used")).toBeUndefined()
})

it("asks before telling the admin a place has closed, and takes it back in one click", async () => {
  await draw(<SayClosed listing={bar} said={false} />)
  await click("Tell us you've closed")
  expect(setMyListingClosed).not.toHaveBeenCalled()
  await click("Yes, it has closed")
  expect(setMyListingClosed).toHaveBeenCalledWith("bar", true)
  await draw(<SayClosed listing={bar} said />)
  await click("We are still open")
  expect(setMyListingClosed).toHaveBeenLastCalledWith("bar", false)
})

it("sends a question, and says nothing to the server while the box is empty", async () => {
  await draw(<AskTheAdmin listing={bar} questions={[{ id: "q", listingId: "bar", question: "Two categories?", askedAt: new Date(), answer: { text: "Yes.", at: new Date() } }]} />)
  expect(host.textContent).toContain("Yes.")
  await click("Send the question")
  expect(askTheAdmin).not.toHaveBeenCalled()
  expect(host.textContent).toContain("Write your question first.")
  await type(host.querySelector("textarea")!, "Can I move?")
  await click("Send the question")
  expect(askTheAdmin).toHaveBeenCalledWith("bar", "Can I move?")
})

it("lists past changes by what they asked for, with the admin's note", async () => {
  const change: PastChange = { id: "c", listingId: "bar", fields: ["title", "hours"], status: "rejected", note: "Send a photo of the sign.", sentAt: new Date(), answeredAt: new Date() }
  await draw(<PastChanges changes={[change]} />)
  expect(host.textContent).toContain("Not approved")
  expect(host.textContent).toContain("The admin said: Send a photo of the sign.")
  await draw(<PastChanges changes={[]} />)
  expect(host.textContent).toBe("")
})

const plan = { id: "p1", kind: "listing", name: "Top of Cafes", priceCents: 2500, currency: "usd", durationDays: 7, renewsMonthly: false, categoryName: "Cafes", spotsLeft: 1 }
const promote = (over: object = {}, waiting: string[] = []) =>
  ({ offers: { plans: [{ ...plan, ...over }], forListing: { bar: ["p1"] }, forProperty: {} }, waiting, purchases: [] }) as unknown as PromoteData

it("sells a spot with one left, and waits for one that is sold out", async () => {
  const show = (given: PromoteData, one = bar) => draw(<SpotsOnSale listing={one} data={data()} promote={given} />)
  await show(promote())
  expect(button("Feature with Top of Cafes")).toBeDefined()
  await show(promote(), diner)
  expect(host.textContent).toBe("No featured spot is on sale for this listing right now.")

  vi.mocked(setSpotWait).mockResolvedValue(undefined as never)
  await show(promote({ spotsLeft: 0 }))
  expect(button("Feature with Top of Cafes")).toBeUndefined()
  await click("Tell me when one is free: Top of Cafes")
  expect(setSpotWait).toHaveBeenCalledWith({ listingId: "bar", planId: "p1", wait: true })
  await show(promote({ spotsLeft: 0 }, ["p1"]))
  expect(host.textContent).toContain("We will email you once, when a spot is free.")
  await click("Stop waiting: Top of Cafes")
  expect(setSpotWait).toHaveBeenLastCalledWith({ listingId: "bar", planId: "p1", wait: false })
})

it("opens a receipt in its own tab, and closes the tab when there is none", async () => {
  const purchase = {
    id: "e1",
    kind: "listing",
    listingId: "bar",
    title: "The Bar",
    planName: "Week",
    amountTotal: 2500,
    currency: "usd",
    status: "expired",
    renewal: null,
    boughtAt: new Date("2026-12-01T12:00:00Z"),
    startsAt: new Date("2026-12-01T12:00:00Z"),
    endsAt: new Date("2026-12-08T12:00:00Z"),
    views: { during: 7, days: 7, before: 60, daysBefore: 30 },
  } as unknown as Purchase
  await draw(<PurchasesCard purchases={[purchase]} />)
  expect(host.textContent).toContain("It brought no more views.")
  const tab = { location: { replace: vi.fn() }, close: vi.fn() }
  vi.spyOn(window, "open").mockReturnValue(tab as unknown as Window)
  const receipt = named([...host.querySelectorAll("button")].at(-1)!)!
  vi.mocked(loadReceipt).mockResolvedValueOnce("https://stripe.test/r")
  await click(receipt)
  expect(tab.location.replace).toHaveBeenCalledWith("https://stripe.test/r")
  vi.mocked(loadReceipt).mockRejectedValueOnce(new Error("none"))
  await click(receipt)
  expect(tab.close).toHaveBeenCalledOnce()
})
