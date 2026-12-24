import { describe, expect, it } from "vitest"

import { describeLeadView } from "./lead-views"
import { buildLeads, chatsToMove, findLead, halfToSwipe, leadAppCounts, leadCard, leadGroupCounts, leadHalves, overMatches, readLeadView, shownLeads, type LeadCard, type LeadChat, type LeadListItem } from "./leads"

const day = (n: number) => new Date(Date.UTC(2099, 0, n, 12))

function card(id: string, patch: Partial<LeadCard> = {}): LeadCard {
  return { id, app: "tinder", name: id, age: 30, photoId: null, score: 70, swipe: "none", swipedBy: null, swipedAt: null, readAt: day(1), sample: false, ...patch }
}

function chat(id: string, patch: Partial<LeadChat> = {}): LeadChat {
  return {
    id,
    app: "tinder",
    profileId: null,
    theirName: id,
    photoId: null,
    lastLine: "",
    lastMessageAt: null,
    matchedAt: day(2),
    unreadCount: 0,
    draft: "",
    draftSendsItself: false,
    flagged: null,
    messagesFromThem: 0,
    messagesFromUs: 0,
    unmatchedBy: null,
    ended: false,
    movedToText: false,
    aiOff: false,
    dateAccepted: false,
    dateAt: null,
    datePlace: "",
    trend: "too_early",
    sample: false,
    ...patch,
  }
}

describe("buildLeads", () => {
  it("makes one lead of a card and its chat, keyed by the card, and a lead of a chat whose card was never read", () => {
    const leads = buildLeads(
      [card("Ana", { swipe: "like", swipedBy: "ai" }), card("Bea")],
      [chat("m-ana", { profileId: "Ana", theirName: "Ana", messagesFromThem: 1 }), chat("m-cleo", { theirName: "Cleo" })]
    )
    expect(leads).toHaveLength(3)
    const ana = leads.find((lead) => lead.name === "Ana")
    expect(ana).toMatchObject({ id: "Ana", profileId: "Ana", matchId: "m-ana", status: "chatting", swipedBy: "ai", score: 70 })
    expect(leads.find((lead) => lead.name === "Cleo")).toMatchObject({ id: "m-cleo", profileId: null, status: "matched" })
    expect(leads.find((lead) => lead.name === "Bea")).toMatchObject({ matchId: null, status: "new" })
  })

  it("never gives two leads one id, and keeps a card the dashboard did not read in", () => {
    const leads = buildLeads(
      [card("Ana")],
      [chat("m-1", { profileId: "Ana", theirName: "Ana" }), chat("m-2", { profileId: "Ana", theirName: "Ana" }), chat("m-3", { profileId: "far", theirName: "Bo" })]
    )
    expect(new Set(leads.map((lead) => lead.id)).size).toBe(leads.length)
    expect(leads.find((lead) => lead.matchId === "m-2")).toMatchObject({ id: "m-2", profileId: null })
    expect(leads.find((lead) => lead.matchId === "m-3")).toMatchObject({ id: "far", profileId: "far", score: null })
  })

  it("gives each lead the status a person would", () => {
    const leads = buildLeads(
      [card("new"), card("liked", { swipe: "super" }), card("passed", { swipe: "pass" })],
      [
        chat("date", { dateAccepted: true, messagesFromThem: 4 }),
        chat("ended", { ended: true }),
        chat("moved", { movedToText: true, dateAccepted: true }),
        chat("gone", { unmatchedBy: "them", dateAccepted: true }),
      ]
    )
    const status = Object.fromEntries(leads.map((lead) => [lead.name, [lead.status, lead.overWhy]]))
    expect(status).toEqual({
      new: ["new", null],
      liked: ["liked", null],
      passed: ["passed", null],
      date: ["date", null],
      ended: ["over", "ended"],
      moved: ["over", "moved"],
      gone: ["over", "unmatched-them"],
    })
    // An unmatched chat is not on the Dates tab, even though they once said yes.
    expect(leads.find((lead) => lead.name === "gone")?.dateAccepted).toBe(false)
  })

  it("says what a chat waits on the member for, and a draft the AI sends by itself waits on nobody", () => {
    const leads = buildLeads(
      [],
      [
        chat("draft", { draft: "Hi" }),
        chat("automated", { draft: "Hi", draftSendsItself: true }),
        chat("taken-over", { draft: "Hi", aiOff: true }),
        chat("question", { flagged: "missing_fact", draft: "Hi" }),
        chat("flag", { flagged: "asked_if_bot" }),
        chat("over", { flagged: "scam", ended: true }),
      ]
    )
    const waiting = Object.fromEntries(leads.map((lead) => [lead.name, lead.waiting]))
    expect(waiting).toEqual({ draft: "draft", automated: null, "taken-over": null, question: "question", flag: "flag", over: null })
  })

  it("has a Second Look card wait on the member, until Later puts it off, and it can still be liked then", () => {
    const now = day(3)
    const near = { app: "facebook", swipe: "pass", swipedBy: "ai", secondLook: true } as const
    const leads = buildLeads([card("Lena", near), card("Later", { ...near, laterUntil: day(4) }), card("Elle", { ...near, secondLook: false })], [], [], now)
    const by = Object.fromEntries(leads.map((lead) => [lead.name, lead]))
    expect(by.Lena).toMatchObject({ status: "passed", waiting: "second-look", canPutOff: true, secondLook: true })
    expect(by.Later).toMatchObject({ waiting: null, canPutOff: false, secondLook: true, laterUntil: day(4) })
    expect(by.Elle).toMatchObject({ waiting: null, secondLook: false })
    expect(leadGroupCounts(leads)).toMatchObject({ waiting: 1, passed: 3 })
    expect(shownLeads(leads, { group: "waiting" }).map((lead) => lead.name)).toEqual(["Lena"])
  })
})

describe("one person on two apps", () => {
  const cards = [card("t-ruth", { name: "Ruth", swipe: "like", score: 70, readAt: day(1) }), card("f-ruth", { app: "facebook", name: "Ruth", score: 82, readAt: day(5) }), card("t-zoe", { name: "Zoe" }), card("f-mila", { app: "facebook", name: "Mila" })]
  const chats = [chat("m-ruth", { profileId: "t-ruth", theirName: "Ruth", lastMessageAt: day(3), lastLine: "Both", lastLineOurs: true, messagesFromThem: 2, draft: "Hi" })]
  const joined = buildLeads(cards, chats, [["f-ruth", "t-ruth"]])
  const ruth = joined.find((lead) => lead.name === "Ruth")!

  it("stays two rows until the member says they are the same, and is then one", () => {
    expect(buildLeads(cards, chats).map((lead) => lead.name).sort()).toEqual(["Mila", "Ruth", "Ruth", "Zoe"])
    expect(joined.map((lead) => lead.name).sort()).toEqual(["Mila", "Ruth", "Zoe"])
    expect(ruth).toMatchObject({ apps: ["tinder", "facebook"], matchId: "m-ruth", lastLine: "Both", lastLineOurs: true, status: "chatting", waiting: "draft" })
    expect(leadHalves(ruth).map((half) => half.app).sort()).toEqual(["facebook", "tinder"])
  })

  it("is found by either card or by its chat, so an old link still opens it", () => {
    for (const id of ["t-ruth", "f-ruth", "m-ruth", ruth.id]) expect(findLead(joined, id)).toBe(ruth)
    expect(findLead(joined, "nobody")).toBeUndefined()
    expect(findLead(joined, undefined)).toBeUndefined()
  })

  it("can still be liked on the app where they were not swiped yet", () => {
    expect(halfToSwipe(ruth)).toMatchObject({ app: "facebook", profileId: "f-ruth" })
    expect(leadCard(ruth)).toBe("f-ruth")
    const swiped = buildLeads(cards.map((item) => ({ ...item, swipe: "like" as const })), chats, [["f-ruth", "t-ruth"]]).find((lead) => lead.name === "Ruth")!
    expect(halfToSwipe(swiped)).toBeUndefined()
    // A lead that waits because of Second Look opens that card, where its Like is, whichever app's card is newer.
    const near = card("f-ruth", { app: "facebook", swipe: "pass", swipedBy: "ai", secondLook: true })
    for (const tinder of [card("t-ruth", { swipe: "like", readAt: day(9) }), card("t-ruth", { readAt: day(9) })]) {
      const lead = buildLeads([tinder, near], [], [["f-ruth", "t-ruth"]])[0]
      expect(lead).toMatchObject({ waiting: "second-look", secondLook: true })
      expect(leadCard(lead)).toBe("f-ruth")
    }
    // With a chat on the other app the chat says what they need, over or a date, and never Second Look.
    for (const [patch, status] of [[{ ended: true }, "over"], [{ dateAccepted: true, dateAt: day(9) }, "date"]] as const) {
      const leads = buildLeads([card("t-ruth", { swipe: "like" }), near], [chat("m", { profileId: "t-ruth", ...patch })], [["f-ruth", "t-ruth"]], day(3))
      expect(leads).toMatchObject([{ status, waiting: null, canPutOff: false, secondLook: true }])
      expect(leadGroupCounts(leads).waiting).toBe(0)
    }
    // Facebook's weekly match is a match already, never swiped.
    expect(halfToSwipe(buildLeads([card("w", { app: "facebook", source: "weekly" })], [])[0])).toBeUndefined()
  })

  it("counts once under All and once under each of their apps", () => {
    expect(leadAppCounts(joined, {})).toMatchObject({ all: 3, tinder: 2, facebook: 2 })
    expect(leadAppCounts(joined, { app: "facebook", tab: "matches" })).toMatchObject({ all: 1, tinder: 1, facebook: 1 })
    expect(shownLeads(joined, { app: "facebook" }).map((lead) => lead.name).sort()).toEqual(["Mila", "Ruth"])
  })

  it("never joins two people the member did not, or a pair whose other card is gone", () => {
    expect(buildLeads(cards, chats, [["t-ruth", "deleted"]]).filter((lead) => lead.name === "Ruth")).toHaveLength(2)
  })
})

describe("shownLeads", () => {
  const leads = buildLeads(
    [
      card("old", { readAt: day(1), score: 90 }),
      card("swiped", { swipe: "like", swipedBy: "member", swipedAt: day(3), score: 55 }),
      card("sample", { readAt: day(4), sample: true, score: null }),
    ],
    [chat("waiting", { matchedAt: day(2), draft: "Hi" }), chat("done", { matchedAt: day(5), ended: true }), chat("yes", { matchedAt: day(6), dateAccepted: true })]
  )
  const names = (view: Parameters<typeof shownLeads>[1]) => shownLeads(leads, view).map((lead) => lead.name)

  it("puts leads waiting on the member first, then the newest change, and hides over leads", () => {
    expect(names({})).toEqual(["waiting", "yes", "sample", "swiped", "old"])
  })

  it("shows over leads with Show over or the Over group", () => {
    expect(names({ over: true })).toContain("done")
    expect(names({ group: "over" })).toEqual(["done"])
  })

  it("narrows by tab, group, who swiped, score, samples and search", () => {
    expect(names({ tab: "matches" })).toEqual(["waiting", "yes"])
    expect(names({ tab: "dates" })).toEqual(["yes"])
    expect(names({ group: "waiting" })).toEqual(["waiting"])
    expect(names({ by: "member" })).toEqual(["swiped"])
    expect(names({ score: 80 })).toEqual(["old"])
    expect(names({ real: true })).not.toContain("sample")
    expect(names({ q: "SWI" })).toEqual(["swiped"])
  })

  it("sorts by score with unscored last, and by name either way", () => {
    expect(names({ sort: "score" })).toEqual(["old", "swiped", "yes", "sample", "waiting"])
    expect(names({ sort: "name" })).toEqual(["old", "sample", "swiped", "waiting", "yes"])
    expect(names({ sort: "name", direction: "desc" })).toEqual(["yes", "waiting", "swiped", "sample", "old"])
  })

  it("counts each group for the left panel", () => {
    expect(leadGroupCounts(leads)).toMatchObject({ waiting: 1, new: 2, liked: 1, matched: 1, date: 1, over: 1 })
  })
})

describe("what the list leaves out", () => {
  const over = { id: "x", name: "Olga", app: "tinder", apps: ["tinder"], status: "over", matchId: "m1", overWhy: "ended", lastLine: "", halves: [] } as unknown as LeadListItem

  it("counts the leads a search finds only under Over, and none once Over is shown (features/11, part 5)", () => {
    expect(overMatches([over], { q: "olga" })).toBe(1)
    expect(overMatches([over], { q: "olga", over: true })).toBe(0)
    expect(overMatches([over], {})).toBe(0)
  })

  it("leaves a chat moved to text already, or unmatched, out of Moved to text (part 14)", () => {
    // Not Over yet: the date is still asked about.
    const moved = { ...over, id: "y", status: "date", overWhy: null, movedToText: true } as LeadListItem
    const unmatched = { ...over, id: "z", overWhy: "unmatched-them" } as LeadListItem
    expect(chatsToMove([over, moved, unmatched])).toEqual([{ id: "x", name: "Olga", matchIds: ["m1"] }])
  })
})

describe("readLeadView", () => {
  it("keeps checked values and leaves the defaults out, so one view is one address", () => {
    expect(readLeadView({ tab: "all", sort: "changed", direction: "desc", over: false })).toEqual({})
    expect(readLeadView({ tab: "dates", q: "  hiking ", group: "waiting", by: "ai", score: "80", over: "true", real: true, sort: "name", direction: "asc" })).toEqual({
      tab: "dates",
      q: "hiking",
      group: "waiting",
      by: "ai",
      score: 80,
      over: true,
      sort: "name",
      real: true,
    })
  })

  it("keeps an app's tab, and an address naming an app Date does not know opens All", () => {
    expect(readLeadView({ app: "facebook", group: "waiting" })).toEqual({ app: "facebook", group: "waiting" })
    expect(readLeadView({ app: "all" })).toEqual({})
    expect(describeLeadView({ app: "facebook", group: "waiting" })).toContain("Facebook Dating")
  })

  it("drops values it does not know", () => {
    expect(readLeadView({ tab: "profiles", group: "everyone", by: "them", score: 75, sort: "age", direction: "up" })).toEqual({})
  })

  it("describes a view in words for the Views menu", () => {
    expect(describeLeadView({ tab: "matches", group: "waiting", score: 80, sort: "score" })).toBe("Matches · Waiting on you · 80 or more · Sort: Score")
    expect(describeLeadView({})).toBe("Every lead")
  })
})
