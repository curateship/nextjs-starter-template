import { describe, expect, it } from "vitest"

import { describeLeadView } from "./lead-views"
import { buildLeads, findLead, halfToSwipe, leadAppCounts, leadCard, leadHalves, needsYouCount, overMatches, readDatingSearch, readLeadView, shownLeads, statusChoices, waitStarted, type LeadCard, type LeadChat, type LeadListItem } from "./leads"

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
    expect(needsYouCount(leads)).toBe(1)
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
      expect(needsYouCount(leads)).toBe(0)
    }
    // Facebook's weekly match is a match already, never swiped.
    expect(halfToSwipe(buildLeads([card("w", { app: "facebook", source: "weekly" })], [])[0])).toBeUndefined()
  })

  it("counts once under All and once under each of their apps", () => {
    expect(leadAppCounts(joined, {})).toMatchObject({ all: 3, tinder: 2, facebook: 2 })
    expect(leadAppCounts(joined, { app: "facebook", matches: true })).toMatchObject({ all: 1, tinder: 1, facebook: 1 })
    expect(shownLeads(joined, { app: "facebook" }).map((lead) => lead.name).sort()).toEqual(["Mila", "Ruth"])
  })

  it("counts a lead found by a word in a message on its apps' tabs", () => {
    const found = new Map([["m-ruth", { chatId: null, messageId: "said", line: "Tell him he's grounded" }]])
    expect(leadAppCounts(joined, { q: "grounded" })).toMatchObject({ all: 0, tinder: 0, facebook: 0 })
    expect(leadAppCounts(joined, { q: "grounded" }, found)).toMatchObject({ all: 1, tinder: 1, facebook: 1 })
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

  it("puts the newest change first and hides over leads", () => {
    expect(names({})).toEqual(["yes", "sample", "swiped", "waiting", "old"])
  })

  it("shows over leads with Show over or the Over group", () => {
    expect(names({ over: true })).toContain("done")
    expect(names({ group: "over" })).toEqual(["done"])
  })

  it("narrows by tab, group, who swiped, score, samples and search", () => {
    expect(names({ matches: true })).toEqual(["yes", "waiting"])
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

  it("gives every app's tab the filters but Needs you, which is a tab of its own", () => {
    expect(leadAppCounts(leads, { group: "waiting" }).all).toBe(5)
    expect(leadAppCounts(leads, { group: "waiting", by: "member" }).all).toBe(1)
  })
})

describe("Needs you", () => {
  const near = { app: "facebook", swipe: "pass", swipedBy: "ai", secondLook: true } as const
  const leads = buildLeads(
    [card("call", { yourCall: true, readAt: day(4) }), card("near", { ...near, swipedAt: day(1) }), card("calm")],
    [
      chat("draft", { draft: "Hi", matchedAt: day(6) }),
      chat("date", { dateAccepted: true, dateAt: day(2) }),
      chat("star", { flagged: "scam", lastMessageAt: day(8), starred: true }),
      chat("stranger", { ended: true, stranger: true, lastMessageAt: day(7) }),
      chat("sample", { flagged: "missing_fact", sample: true, lastMessageAt: day(5) }),
    ],
    [],
    day(9)
  )

  it("holds every lead waiting, samples and cards with no chat too, and its number is its rows", () => {
    const rows = shownLeads(leads, { group: "waiting" }, day(9))
    expect(rows).toHaveLength(needsYouCount(leads))
    // Starred first, then the longest wait, and Second Look last, since nobody is waiting for an answer.
    expect(rows.map((lead) => lead.name)).toEqual(["star", "date", "call", "sample", "draft", "stranger", "near"])
  })

  it("narrows by app, and a column sorts it as anywhere", () => {
    expect(shownLeads(leads, { group: "waiting", app: "facebook" }).map((lead) => lead.name)).toEqual(["near"])
    expect(shownLeads(leads, { group: "waiting", direction: "asc" }).map((lead) => lead.name).slice(0, 2)).toEqual(["star", "near"])
  })

  it("says when a wait started", () => {
    expect(waitStarted(null, { readAt: day(1) })).toBeNull()
    expect(waitStarted("after", { dateAt: day(2), lastMessageAt: day(1) })).toEqual(new Date(day(2).getTime() + 3 * 3_600_000))
    expect(waitStarted("draft", { dateAt: day(9), lastMessageAt: day(3) })).toEqual(day(3))
    expect(waitStarted("decide", { readAt: day(4), swipedAt: day(6) })).toEqual(day(4))
    expect(waitStarted("second-look", { readAt: day(4), swipedAt: day(6) })).toEqual(day(6))
  })
})

describe("the member's own name and score", () => {
  it("show, sort and filter in place of the app's, which stay beside them", () => {
    const leads = buildLeads([card("Ana", { ownName: "Ana climbing", ownScore: 95 }), card("Bea", { score: 80 })], [])
    expect(leads.find((lead) => lead.nameOnApp === "Ana")).toMatchObject({ name: "Ana climbing", score: 95, aiScore: 70 })
    expect(shownLeads(leads, { sort: "score" }).map((lead) => lead.nameOnApp)).toEqual(["Ana", "Bea"])
    expect(shownLeads(leads, { score: 90 }).map((lead) => lead.nameOnApp)).toEqual(["Ana"])
    for (const q of ["climbing", "ana"]) expect(shownLeads(leads, { q }).map((lead) => lead.nameOnApp)).toEqual(["Ana"])
  })

  it("stay when the card gets a chat, and are both halves' of a joined person", () => {
    expect(buildLeads([card("Ana", { ownName: "Annie", ownScore: 12 })], [chat("m", { profileId: "Ana", theirName: "Ana" })])[0]).toMatchObject({ name: "Annie", score: 12, aiScore: 70 })
    const [joined] = buildLeads([card("t", { name: "Ruth", ownName: "Ruthie" }), card("f", { app: "facebook", name: "Ruth A", readAt: day(5) })], [], [["t", "f"]])
    expect(joined).toMatchObject({ name: "Ruthie", nameOnApp: "Ruth A" })
    expect(joined.halves.map((half) => half.name)).toEqual(["Ruthie", "Ruthie"])
    expect(shownLeads([joined], { q: "ruth a" })).toHaveLength(1)
  })
})

describe("what Status can be changed to", () => {
  const now = day(9)
  const offers = (cards: LeadCard[], chats: LeadChat[]) => statusChoices(buildLeads(cards, chats, [], now)[0], now).map((choice) => choice.to)

  it("likes or passes a new card, likes one on Second Look, and nothing once it is swiped or on its way", () => {
    expect(offers([card("a")], [])).toEqual(["liked", "passed"])
    expect(offers([card("a", { swipe: "pass", secondLook: true })], [])).toEqual(["liked"])
    for (const patch of [{ swipe: "like" }, { swipe: "pass" }, { swipeOnWay: true }, { swipe: "pass", secondLook: true, swipeOnWay: true }, { sample: true }, { source: "weekly" }] as const) expect(offers([card("a", patch)], [])).toEqual([])
  })

  it("sets a date or ends a chat, and answers for a date once its time came", () => {
    expect(offers([], [chat("a")])).toEqual(["date", "over"])
    expect(offers([], [chat("a", { messagesFromThem: 1 })])).toEqual(["date", "over"])
    expect(offers([], [chat("a", { dateAccepted: true })])).toEqual(["date", "over"])
    expect(offers([], [chat("a", { dateAccepted: true, dateAt: day(10) })])).toEqual(["date", "over"])
    expect(offers([], [chat("a", { dateAccepted: true, dateAt: day(8) })])).toEqual(["date", "dated", "over"])
    expect(offers([], [chat("a", { dateAccepted: true, dateAt: day(8), dateOutcome: "well" })])).toEqual(["dated", "date", "over"])
  })

  it("takes an end back, and offers nothing for one that can't be", () => {
    expect(offers([], [chat("a", { ended: true })])).toEqual(["not-over"])
    expect(offers([], [chat("a", { ended: true, endedByMember: true })])).toEqual(["not-over"])
    expect(offers([], [chat("a", { dateAccepted: true, dateAt: day(8), dateOutcome: "no_spark" })])).toEqual(["dated"])
    for (const patch of [{ unmatchedBy: "them" }, { unmatchedBy: "member" }, { ended: true, blocked: true }, { movedToText: true }] as const) expect(offers([], [chat("a", patch)])).toEqual([])
  })

  it("acts on the half whose status shows", () => {
    const [lead] = buildLeads([card("t", { swipe: "like" }), card("f", { app: "facebook", swipe: "like" })], [chat("older", { profileId: "t", dateAccepted: true, lastMessageAt: day(3) }), chat("newer", { profileId: "f", messagesFromThem: 1, lastMessageAt: day(8) })], [["t", "f"]], now)
    expect(lead).toMatchObject({ status: "date", matchId: "newer" })
    expect(statusChoices(lead, now).map((choice) => choice.half.matchId)).toEqual(["older", "older"])
  })
})

describe("what the list leaves out", () => {
  const over = { id: "x", name: "Olga", app: "tinder", apps: ["tinder"], status: "over", matchId: "m1", overWhy: "ended", lastLine: "", halves: [] } as unknown as LeadListItem

  it("counts the leads a search finds only under Over, and none once Over is shown (features/11, part 5)", () => {
    expect(overMatches([over], { q: "olga" })).toBe(1)
    expect(overMatches([over], { q: "olga", over: true })).toBe(0)
    expect(overMatches([over], {})).toBe(0)
  })
})

describe("readLeadView", () => {
  it("keeps checked values and leaves the defaults out, so one view is one address", () => {
    expect(readLeadView({ tab: "all", sort: "changed", direction: "desc", over: false })).toEqual({})
    expect(readLeadView({ tab: "dates", q: "  hiking ", group: "date", by: "ai", score: "80", over: "true", real: true, sort: "name", direction: "asc" })).toEqual({
      tab: "dates",
      q: "hiking",
      group: "date",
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

  it("opens the rows an old address named in their new places", () => {
    expect(readLeadView({ tab: "matches" })).toEqual({ matches: true })
    expect(readLeadView({ tab: "matches", app: "tinder", score: 80 })).toEqual({ matches: true, app: "tinder", score: 80 })
    expect(readLeadView({ tab: "dates", group: "waiting" })).toEqual({ group: "waiting" })
    expect(readDatingSearch({ open: "phone", q: "hi" })).toEqual({ tab: "devices", open: "phone" })
    expect(readDatingSearch({ open: "me" })).toEqual({ tab: "devices", open: "me" })
    expect(readDatingSearch({ tab: "devices", open: "phone-2" })).toEqual({ tab: "devices", open: "phone-2" })
    expect(readDatingSearch({ open: "card-1", group: "waiting", app: "tinder" })).toEqual({ group: "waiting", app: "tinder", open: "card-1" })
  })

  it("drops values it does not know", () => {
    expect(readLeadView({ tab: "profiles", group: "everyone", by: "them", score: 75, sort: "age", direction: "up" })).toEqual({})
  })

  it("describes a view in words for the Views menu", () => {
    expect(describeLeadView({ group: "waiting", matches: true, score: 80, sort: "score" })).toBe("Needs you · Matches · 80 or more · Sort: Score")
    expect(describeLeadView({})).toBe("Every lead")
  })
})
