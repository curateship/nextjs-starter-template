import { describe, expect, it } from "vitest"

import { blankListingHours } from "@/lib/directory/listing-details"

import type { BusinessData } from "./business"
import type { InboxItem, OwnerReport, PastChange } from "./desk"
import { wholeInbox } from "./inbox"
import { ownerNeeds } from "./owner-needs"
import { spotViewsText } from "./purchase-words"

const NOW = Date.parse("2027-01-02T12:00:00Z")
const ago = (days: number) => new Date(NOW - days * 86_400_000)

const listing = (over: object = {}) => ({
  listingId: "bar",
  siteId: "alpha",
  title: "The Bar",
  status: "published",
  featuredImage: "/bar.jpg",
  hours: { ...blankListingHours(), monday: { open: "09:00", close: "17:00" } },
  pendingChanges: null,
  changeRefused: null,
  ...over,
})

type Parts = { listing?: object; deals?: object[]; events?: object[]; jobs?: object[]; desk?: Partial<BusinessData["desk"]>; on?: boolean }
const needs = ({ listing: one = listing(), deals = [], events = [], jobs = [], desk = {}, on = true }: Parts) =>
  ownerNeeds(
    {
      listings: [one],
      deals: { deals: { bar: deals }, sites: { alpha: { dealsOn: on } } },
      events: { events: { bar: events }, sites: { alpha: { eventsOn: on } } },
      jobs: { jobs: { bar: jobs }, sites: { alpha: { jobsOn: on } } },
      properties: { properties: {}, sites: {} },
      desk: { inbox: [], reports: [], changes: [], endingSpots: [], ...desk },
    } as unknown as BusinessData,
    NOW
  )

const item = (id: string, over: Partial<InboxItem> = {}): InboxItem => ({
  id,
  kind: "message",
  listingId: "bar",
  about: "The Bar",
  opens: null,
  name: id,
  email: `${id}@x.test`,
  text: "",
  at: ago(1),
  open: true,
  message: { id, emailFailed: false },
  ...over,
})

describe("what an owner is asked to do", () => {
  it("is nothing while there is nothing wrong", () => expect(needs({})).toEqual([]))

  it("is one row for a listing's messages and one for each job's applicants", () => {
    const applicant = (id: string, job: string) => item(id, { kind: "applicant", about: job, opens: { search: "applicants", id: job }, message: null })
    const found = needs({ desk: { inbox: [item("Sam"), item("Kim"), item("Lee", { open: false }), applicant("a", "cook"), applicant("b", "cook"), applicant("c", "host")] } })
    expect(found.map(({ title, entry, search }) => [title, entry, search])).toEqual([
      ["2 messages to answer", "messages", {}],
      ["2 new applicants", "jobs", { applicants: "cook" }],
      ["1 new applicant", "jobs", { applicants: "host" }],
    ])
  })

  it("asks for a photo or hours only where the change that waits has neither", () => {
    const bare = { featuredImage: "", hours: blankListingHours() }
    expect(needs({ listing: listing(bare) }).map((need) => need.title)).toEqual(["Your listing has no photo and no opening hours"])
    expect(needs({ listing: listing({ ...bare, pendingChanges: { featuredImage: "/new.jpg" } }) })[0]!.title).toBe("Your listing has no opening hours")
    expect(needs({ listing: listing({ ...bare, status: "draft" }) })).toEqual([])
  })

  it("asks about a refusal for 30 days, with what the admin said", () => {
    const refused = (days: number) => ({
      requestId: "r1",
      title: "Free cookie",
      status: "rejected",
      reviewNote: "Which cookie?",
      refusedAt: ago(days),
      live: null,
    })
    expect(needs({ deals: [refused(29)] })).toMatchObject([{ title: "Free cookie was not approved", line: "The admin said: Which cookie?", search: { fix: "r1" } }])
    expect(needs({ deals: [refused(31)] })).toEqual([])
    // The page is switched off, so there is nowhere to fix it.
    expect(needs({ deals: [refused(1)], on: false })).toEqual([])
  })

  it("asks for what a running deal and a coming event are missing", () => {
    const deal = (stage: string) => ({
      requestId: "r1",
      title: "Free cookie",
      refusedAt: null,
      live: { stage, changeWaiting: false, content: { coverImage: "", endDate: null } },
    })
    const event = (over: object) => ({ id: "e1", title: "Quiz", refusedAt: null, ended: false, changeWaiting: false, missing: ["endTime"], ...over })
    expect(needs({ deals: [deal("on")], events: [event({})] }).map(({ title, button }) => [title, button])).toEqual([
      ["Free cookie has no photo and no last day", "Add them"],
      ["Quiz has no end time", "Add an end time"],
    ])
    expect(needs({ deals: [deal("ended")], events: [event({ ended: true }), event({ changeWaiting: true })] })).toEqual([])
  })

  it("drops a visitor's report once the owner has sent a change to those boxes", () => {
    const report: OwnerReport = { id: "r", listingId: "bar", reason: "wrong_hours", note: "Shut on Monday", at: ago(2) }
    const change = (over: Partial<PastChange>): PastChange => ({ id: "c", listingId: "bar", fields: ["hours"], status: "pending", note: "", sentAt: ago(1), answeredAt: null, ...over })
    const left = (changes: PastChange[]) => needs({ desk: { reports: [report], changes } }).length
    expect(left([])).toBe(1)
    expect(left([change({})])).toBe(0)
    expect(left([change({ fields: ["title"] })])).toBe(1)
    expect(left([change({ sentAt: ago(3) })])).toBe(1)
    expect(left([change({ status: "rejected", answeredAt: ago(0) })])).toBe(1)
  })
})

describe("the owner's messages", () => {
  const events = (people: { name: string; signedUpAt: Date }[]) =>
    ({ events: { diner: [{ id: "e", title: "Quiz", signUps: { people: people.map((each) => ({ email: "", answer: "", ...each })) } }] }, sites: {} }) as unknown as BusinessData["events"]

  it("puts sign-ups among them, newest first, for the picked listing and for all", () => {
    const signUps = events([{ name: "Ana", signedUpAt: ago(0) }, { name: "Old", signedUpAt: ago(91) }])
    const items = [item("Sam", { at: ago(2) }), item("Page", { listingId: null, at: ago(3) })]
    const names = (listingId: string | null) => wholeInbox(items, signUps, listingId, NOW).map((each) => each.name)
    expect(names(null)).toEqual(["Ana", "Sam", "Page"])
    expect(names("bar")).toEqual(["Sam", "Page"])
    expect(names("diner")).toEqual(["Ana", "Page"])
  })
})

describe("what a featured spot did", () => {
  it("says so plainly when it brought nothing", () => {
    expect(spotViewsText({ during: 140, days: 7, before: 90, daysBefore: 30 }, false)).toBe("140 views in 7 days, about 20 a day. The 30 days before had about 3 a day.")
    expect(spotViewsText({ during: 7, days: 7, before: 60, daysBefore: 30 }, false)).toBe(
      "7 views in 7 days, about 1 a day. The 30 days before had about 2 a day. It brought no more views."
    )
    expect(spotViewsText({ during: 0, days: 1, before: 0, daysBefore: 30 }, true)).toBe(
      "0 views in 1 day so far, none a day. The 30 days before had none a day. It has brought no more views yet."
    )
  })
})
