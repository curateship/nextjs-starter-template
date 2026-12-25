// @vitest-environment jsdom
import { act, useState } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, children }: { to: string; children: React.ReactNode }) => <a href={to}>{children}</a>,
  // The shell's three panels, reached through the widgets, read the signed-in route.
  getRouteApi: () => ({ useLoaderData: () => ({ user: { id: "user" }, workspaces: { workspaces: [] } }) }),
  useNavigate: () => vi.fn(),
  redirect: vi.fn(),
}))
vi.mock("@/components/settings/use-reported-save-status", () => ({ useReportedSaveStatus: () => vi.fn() }))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: vi.fn(), dismissErrorToast: vi.fn() }))
const saved = vi.hoisted(() => [] as unknown[])
const learned = vi.hoisted(() => ["ha, deal", "see you there"])
vi.mock("@/lib/api/dating/settings", async () => {
  const { DEFAULT_DATING_RULES, DEFAULT_DATING_YOU } = await import("@/lib/dating/settings")
  const keep = (part: string) => async (...values: unknown[]) => {
    saved.push([part, ...values])
  }
  return {
    loadDatingSettings: async () => ({
      you: { ...DEFAULT_DATING_YOU, spendCapDollars: 20, pauseSwipingAt: null },
      rules: { tinder: DEFAULT_DATING_RULES, facebook: { ...DEFAULT_DATING_RULES, swipesPerDay: 50, swipesPerHour: 20 } },
    }),
    saveDatingYouNow: keep("you"),
    saveSpendCapNow: keep("cap"),
    savePauseSwipingNow: keep("pause"),
    saveDatingRulesNow: keep("rules"),
  }
})
vi.mock("@/lib/api/dating/phone", () => ({}))
vi.mock("@/lib/api/dating/chats", () => ({
  loadGoogleCalendar: async () => ({ connected: false, available: false, email: "", lastError: "" }),
  disconnectGoogleCalendar: async () => {},
  loadLearnedMessages: async () => learned.map((text) => ({ id: text, matchId: "m1", theirName: "Vera", app: "tinder", text })),
  dropLearned: async (id: string) => {
    learned.splice(learned.indexOf(id), 1)
  },
  learnFromAgain: async (id: string) => {
    learned.push(id)
  },
}))

import { DatesMonth } from "@/components/dating/dates-month"
import { AppsGroup, PhoneAndProfileGroup, type DatingMenuActions } from "@/components/dating/dating-menu"
import { DatingOverview } from "@/components/dating/dating-overview"
import { DatingRulesTab, DatingYouTab, useDatingSettings, type RulesTab as ShownRules } from "@/components/dating/dating-settings"
import { AiDetails, SwipingDetails } from "@/components/dating/phone-panel"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { DatingDashboard } from "@/lib/api/dating/dashboard"
import { buildLeads, type LeadCard } from "@/lib/dating/leads"
import type { DatingApp } from "@/lib/dating/options"
import type { DatingRules } from "@/lib/dating/settings"
import { showErrorToast } from "@/lib/toast/error-toast"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

/**
 * What a browser would show of task "features/02-swiping-and-scoring": the
 * Swiping lines (in the dashboard's Phone view since
 * "features/05-dashboard-layout"), What's working and what a match costs (in
 * the dashboard's left panel), and the new Settings fields, drawn by the real
 * components with the data the dashboard sends.
 */

const at = new Date("2099-01-01T19:00:00Z")

/** Tinder, swiping on the schedule. */
const tinder: DatingDashboard["apps"][number] = {
  app: "tinder",
  paused: false,
  pausedUntil: "",
  hold: null,
  startsAt: null,
  swipesAgain: false,
  phoneId: "phone",
  running: true,
  runningSince: at,
  startedBy: "schedule",
  stopWhy: "",
  stopWhyAt: null,
  stopped: null,
  rules: {
    likeAbove: 70,
    automate: false,
    swipesPerHour: 60,
    messagesPerHour: 20,
    quietStart: 1,
    quietEnd: 7,
    timeZone: "UTC",
    swipesPerDay: 150,
    likesPerDay: null,
    windows: [{ slot: 1, start: 19, end: 22 }],
  },
  hour: { swipes: 12, messages: 1, swipesToday: 47, likesToday: 30 },
  discovery: { state: "set", distance: "25 km", ageMin: 28, ageMax: 36, at },
  walks: { current: null, waiting: 0, recent: [] },
  appBreak: { on: null, at: null },
}

const facebook: DatingDashboard["apps"][number] = {
  ...tinder,
  app: "facebook",
  phoneId: null,
  running: false,
  runningSince: null,
  startedBy: null,
  rules: { ...tinder.rules, swipesPerDay: 50, swipesPerHour: 20 },
  hour: { swipes: 0, messages: 0, swipesToday: 3, likesToday: 1 },
}

const dashboard: DatingDashboard = {
  siteId: "site",
  apps: [tinder],
  reads: [],
  everythingPaused: false,
  everythingPausedUntil: "",
  filledIn: { lookingFor: true, aboutMe: true },
  usualPlaces: [],
  daysOff: [],
  phones: [
    {
      id: "phone",
      name: "Pixel 8a",
      model: "",
      androidVersion: "",
      appVersion: "",
      paired: true,
      pairedAt: at,
      lastSeenAt: at,
      here: true,
      batteryPercent: 80,
      timeZone: "UTC",
      tinderVersion: "15.0",
      tinderInFront: true,
      facebookVersion: "",
      facebookInFront: false,
      chatAppVersions: {},
      can: [],
      inControl: true,
      phoneSwitchOn: true,
    },
  ],
  filters: { maxDistanceKm: 25, ageMin: 28, ageMax: 36 },
  spend: { dollars: 4.2, byApp: [{ app: "tinder", dollars: 4.2 }], capDollars: 20, pace: "" },
  matchCost: { dollars: 4.2, matches: 3, dates: 0, perMatch: 1.4, perDate: null },
  learningFrom: 7,
  bands: [
    { from: 80, to: 89, likes: 40, matches: 9, replied: 5, datesWell: 1 },
    { from: 70, to: 79, likes: 3, matches: 1, replied: 0, datesWell: 0 },
  ],
  leads: [],
  own: null,
  tally: [{ day: "2099-01-01", swipes: 47, likes: 20, matches: 3, messages: 4, datesProposed: 0 }],
  drafts: { unchanged: 0, of: 0 },
  openers: [],
  compare: { rows: [], moveHours: null },
  likeLines: [],
  chatEnds: { total: 0, ends: [], suggestions: [] },
  passReasons: { total: 0, reasons: [] },
  hours: [],
  openerLean: null,
  calendarConnected: false,
  chatApps: [],
  chatAppOrder: ["whatsapp", "zalo", "viber", "text", "instagram", "telegram"],
  moveAtScore: 80,
  strangers: [],
  afterMove: [],
}

function card(id: string, app: DatingApp, patch: Partial<LeadCard> = {}): LeadCard {
  return { id, app, name: id, age: 30, photoId: null, score: 70, swipe: "none", swipedBy: null, swipedAt: null, readAt: at, sample: false, ...patch }
}

/** Both apps: one lead waiting on Tinder, two on Facebook Dating. */
const both: DatingDashboard = {
  ...dashboard,
  apps: [tinder, facebook],
  spend: { dollars: 7, byApp: [{ app: "tinder", dollars: 4.2 }, { app: "facebook", dollars: 2.8 }], capDollars: 20, pace: "" },
  leads: buildLeads([card("Ana", "tinder", { yourCall: true }), card("Bea", "facebook", { yourCall: true }), card("Cleo", "facebook", { yourCall: true }), card("Dia", "facebook")], []),
  compare: {
    rows: (["tinder", "facebook"] as const).map((app) => ({ app, likes: 100, matches: 9, perHundred: 9, replied: 3, dates: 0, dollars: 3, perMatch: 0.33 })),
    moveHours: { to: "facebook", words: "Facebook Dating made 9 matches out of 100 likes this month, Tinder 4. Give Facebook Dating more hours?" },
  },
}

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>

async function mount(element: React.ReactElement) {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root.render(<TooltipProvider>{element}</TooltipProvider>))
}

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

function text(): string {
  return (host.textContent ?? "").replace(/\s+/g, " ")
}

describe("the Phone view's Swiping and the left panel", () => {
  it("shows today's swipes, the learning count and Tinder's filters, and leaves the rules to Settings", async () => {
    await mount(
      <div>
        <SwipingDetails data={dashboard} app={tinder} onFillIn={vi.fn()} />
        <AiDetails data={dashboard} />
      </div>
    )
    const shown = text()
    expect(shown).toContain("Running since")
    expect(shown).toContain("started by the schedule")
    expect(shown).toContain("Swipes today47 of 150")
    expect(shown).toContain("Learning from 7 of your swipes")
    expect(shown).toContain("Tinder set to 25 km, ages 28 to 36")
    expect(shown).not.toContain("Quiet hours")
    expect(shown).not.toContain("Schedule")
  })

  it("says why the schedule starts nothing while Looking for is empty, with Fill it in beside it (features/13, part 7)", async () => {
    const fillIn = vi.fn()
    const empty = { ...dashboard, filledIn: { lookingFor: false, aboutMe: true } }
    const stopped = { ...tinder, running: false, runningSince: null, startedBy: null }
    await mount(
      <div>
        <SwipingDetails data={empty} app={stopped} onFillIn={fillIn} />
        <SwipingDetails data={empty} app={{ ...stopped, rules: { ...tinder.rules, windows: [] } }} onFillIn={vi.fn()} />
        <SwipingDetails data={dashboard} app={stopped} onFillIn={vi.fn()} />
      </div>
    )
    expect(text().match(/The schedule can't start swiping while Looking for is empty/g)).toHaveLength(1)
    expect(text().match(/Swiping can't start while Looking for is empty/g)).toHaveLength(1)
    const buttons = [...host.querySelectorAll("button")].filter((button) => button.textContent === "Fill it in")
    expect(buttons).toHaveLength(2)
    act(() => buttons[0].click())
    expect(fillIn).toHaveBeenCalledTimes(1)
  })

  it("says what a match costs, and counts liked cards by band, saying a thin band is not enough yet", async () => {
    await mount(
      <DatingOverview
        data={dashboard}
        layout={{ top: { columns: 2, spots: ["spend", "working"] }, bottom: { columns: 0, spots: [] } }}
        busy={null}
        onChange={vi.fn()}
        onReadCard={vi.fn()}
        onReadChats={vi.fn()}
        onChangeRules={vi.fn()}
      />
    )
    const shown = text()
    expect(shown).toContain("Cost per match$1.40")
    expect(shown).toContain("Cost per dateNone yet")
    expect(shown).toContain("80 to 899 of 40 likes matched, 5 replied, 1 date went well")
    expect(shown).toContain("70 to 793 likes, not enough yet")
  })

  const overview = (data: DatingDashboard, spots: string[], over: { onReadCard?: (app: DatingApp) => void; onChangeRules?: (app?: DatingApp) => void } = {}) => (
    <DatingOverview
      data={data}
      layout={{ top: { columns: 1, spots }, bottom: { columns: 0, spots: [] } }}
      busy={null}
      onChange={vi.fn()}
      onReadCard={over.onReadCard ?? vi.fn()}
      onReadChats={vi.fn()}
      onChangeRules={over.onChangeRules ?? vi.fn()}
    />
  )

  it("adds both apps up on Today and splits the one cap's spend between them", async () => {
    await mount(overview(both, ["today"]))
    expect(text()).toContain("Swipes50 of 200")
    await act(async () => root.render(<TooltipProvider>{overview(both, ["spend"])}</TooltipProvider>))
    expect(text()).toContain("$7.00 of $20")
    expect(text()).toContain("Tinder $4.20 · Facebook Dating $2.80")
  })

  it("shows where chats end, why cards get passed and the hours, and says when there is too little (features/10, parts 27 to 29)", async () => {
    await mount(overview(dashboard, ["ends"]))
    expect(text()).toContain("0 chats ended, not enough yet.")
    const draw = (data: Partial<DatingDashboard>, spot: string) => act(async () => root.render(<TooltipProvider>{overview({ ...dashboard, ...data }, [spot])}</TooltipProvider>))
    await draw({ chatEnds: { total: 21, ends: [{ end: "opener", count: 12 }, { end: "them", count: 9 }], suggestions: [{ from: 4, to: 5, asked: 8, yes: 3 }] } }, "ends")
    expect(text()).toContain("First message, no answer12")
    expect(text()).toContain("Ended chats21")
    expect(text()).toContain("At 4 to 5 messages each: 3 of 8 said yes.")
    await draw({ passReasons: { total: 5, reasons: [{ words: "Smoker", count: 3 }, { words: "Outside your ages", count: 2 }] } }, "passes")
    expect(text()).toContain("Smoker3")
    expect(text()).toContain("Passed this month5")
    await draw({ hours: [{ hour: 21, likes: 50, matches: 6 }, { hour: 22, likes: 4, matches: 1 }] }, "hours")
    expect(text()).toContain("9:00 PM12 per 100 likes")
    expect(text()).toContain("10:00 PM4 likes, not enough yet")
  })

  it("says the AI's lean, the cap's pace and a like line worth raising, which opens that app's Rules (features/10, parts 6, 30 and 31)", async () => {
    const rules = vi.fn()
    await mount(overview({ ...dashboard, openers: [{ style: "joke", sent: 12, replied: 6 }], openerLean: "joke", spend: { ...dashboard.spend, pace: "At this pace the cap is reached on 22 Jan." } }, ["openers"]))
    expect(text()).toContain("The AI now leans to: A joke.")
    await act(async () => root.render(<TooltipProvider>{overview({ ...dashboard, spend: { ...dashboard.spend, pace: "At this pace the cap is reached on 22 Jan." } }, ["spend"])}</TooltipProvider>))
    expect(text()).toContain("At this pace the cap is reached on 22 Jan.")
    await act(async () => root.render(<TooltipProvider>{overview({ ...dashboard, likeLines: [{ app: "tinder", words: "Raise the like line to 80?" }] }, ["working"], { onChangeRules: rules })}</TooltipProvider>))
    const button = [...host.querySelectorAll("button")].find((item) => item.textContent?.trim() === "Change like line") as HTMLButtonElement
    await act(async () => button.click())
    expect(rules).toHaveBeenCalledWith("tinder")
  })

  it("opens the better app's hours from Compare apps", async () => {
    const hours = vi.fn()
    await mount(overview(both, ["compare"], { onChangeRules: hours }))
    expect(text()).toContain("Give Facebook Dating more hours?")
    // A column for each app, a row for each number (features/11, part 19).
    const cells = [...host.querySelectorAll("tr")].map((row) => [...row.children].map((cell) => cell.textContent))
    expect(cells[0]).toEqual(["This month", "Tinder", "Facebook Dating"])
    expect(cells[2]).toEqual(["Matches out of 100 likes", "9", "9"])
    const button = [...host.querySelectorAll("button")].find((item) => item.textContent?.trim() === "Change hours") as HTMLButtonElement
    await act(async () => button.click())
    expect(hours).toHaveBeenCalledWith("facebook")
  })
})

describe("the phone, the profile and the apps in the left panel's ⋮ (Misc, 24 Dec 2026)", () => {
  const actions = (): DatingMenuActions => ({ onOpen: vi.fn(), onAddApp: vi.fn(), onDeleteApp: vi.fn(), onPause: vi.fn(), busy: null })
  const row = (name: string) => [...host.querySelectorAll("button")].find((button) => button.textContent?.trim().startsWith(name)) as HTMLButtonElement
  /** Opens an app's row and gives back the rows that dropped from it. */
  const openRow = async (name: string) => {
    await act(async () => row(name).dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })))
    return [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')]
  }

  it("has a row per paired phone, which opens the Phone panel, and says what it is doing", async () => {
    const open = vi.fn()
    await mount(<PhoneAndProfileGroup data={both} onOpen={open} />)
    expect(row("Pixel 8a").textContent).toBe("Pixel 8aHere, swiping Tinder, 47 of 150")
    await act(async () => row("Pixel 8a").click())
    expect(open).toHaveBeenCalledWith("phone")
    await act(async () => row("My Tinder profile").click())
    expect(open).toHaveBeenLastCalledWith("me")
  })

  it("still opens the Phone panel with no phone paired, where Pair a phone is", async () => {
    const open = vi.fn()
    await mount(<PhoneAndProfileGroup data={{ ...both, phones: [] }} onOpen={open} />)
    await act(async () => row("Phone").click())
    expect(text()).toContain("No phone paired")
    expect(open).toHaveBeenCalledWith("phone")
  })

  it("offers My Tinder profile only once Tinder is set up", async () => {
    await mount(<PhoneAndProfileGroup data={{ ...both, apps: [facebook] }} onOpen={vi.fn()} />)
    expect(text()).not.toContain("My Tinder profile")
  })

  it("pauses or deletes one app from its row", async () => {
    const acts = actions()
    await mount(<AppsGroup data={both} actions={acts} />)
    const [pause] = await openRow("Tinder")
    expect(pause.textContent).toBe("Pause")
    await act(async () => pause.click())
    expect(acts.onPause).toHaveBeenCalledWith("tinder", true)
    const [, remove] = await openRow("Facebook Dating")
    expect(remove.textContent).toBe("Delete")
    await act(async () => remove.click())
    expect(acts.onDeleteApp).toHaveBeenCalledWith("facebook")
  })

  it("says until when an app is paused, and resumes it", async () => {
    const acts = actions()
    await mount(<AppsGroup data={{ ...both, apps: [{ ...tinder, paused: true, pausedUntil: "2099-01-05" }, facebook] }} actions={acts} />)
    expect(row("Tinder").textContent).toBe("TinderPaused until Mon 5 Jan")
    expect(row("Facebook Dating").textContent).toBe("Facebook DatingOn")
    const [resume] = await openRow("Tinder")
    expect(resume.textContent).toBe("Resume")
    await act(async () => resume.click())
    expect(acts.onPause).toHaveBeenCalledWith("tinder", false)
  })

  it("says everything is paused, on each app's row and once under them", async () => {
    await mount(<AppsGroup data={{ ...both, everythingPaused: true, everythingPausedUntil: "2099-01-05" }} actions={actions()} />)
    expect(row("Tinder").textContent).toBe("TinderPaused")
    expect(text()).toContain("Everything is paused until Mon 5 Jan.")
  })
})

describe("the month on Dates", () => {
  it("turns to a date the member just set, and to no other by itself (features/13, part 29)", async () => {
    const sofia = { id: "sofia", name: "Sofia", dateAt: new Date(2099, 0, 14, 19, 0), dateAccepted: true } as Parameters<typeof DatesMonth>[0]["leads"][number]
    const month = (turnTo: Date | null, dateAt = sofia.dateAt) => <DatesMonth leads={[{ ...sofia, dateAt }]} daysOff={[]} turnTo={turnTo} onOpen={vi.fn()} onMarkDays={vi.fn()} />
    const draw = (element: React.ReactElement) => act(async () => root.render(<TooltipProvider>{element}</TooltipProvider>))
    await mount(month(null))
    expect(text()).toContain("January 2099 · 1 date")
    // The phone or the AI moved it.
    await draw(month(null, new Date(2099, 1, 3, 19, 0)))
    expect(text()).toContain("January 2099 · 0 dates")
    const mine = new Date(2099, 2, 5, 19, 0)
    await draw(month(mine, mine))
    expect(text()).toContain("March 2099 · 1 date")
  })

  it("writes each date in its day, opens on the month of the next one, and opens the lead on a press", async () => {
    const open = vi.fn()
    const lead = (id: string, name: string, dateAt: Date | null, dateAccepted = true) =>
      ({ id, name, dateAt, dateAccepted }) as Parameters<typeof DatesMonth>[0]["leads"][number]
    await mount(
      <DatesMonth
        leads={[lead("sofia", "Sofia", new Date(2099, 0, 14, 19, 0)), lead("noor", "Noor", null), lead("amara", "Amara", new Date(2099, 0, 20, 18, 0), false)]}
        daysOff={[]}
        turnTo={null}
        onOpen={open}
        onMarkDays={vi.fn()}
      />
    )
    expect(text()).toContain("January 2099 · 1 date")
    const day = host.querySelector('[aria-label$="January 14: 1 date"]') as HTMLElement
    expect(day.textContent).toContain("7:00 PM Sofia")
    expect(text()).not.toContain("Amara")
    await act(async () => (day.querySelector("li button") as HTMLButtonElement).click())
    expect(open).toHaveBeenCalledWith("sofia")
  })
})

describe("what holds the swiping", () => {
  const card = (over: Partial<typeof tinder>) => mount(<SwipingDetails data={dashboard} app={{ ...tinder, ...over }} onFillIn={vi.fn()} />)
  const again = () => {
    act(() => root.unmount())
    host.remove()
  }

  it("says how many leads need the member and when it goes on, or until when a break lasts (features/14, parts 6 and 7)", async () => {
    await card({ hold: { why: "leads", leads: 10, goesOnAt: 9 } })
    expect(text()).toContain("Waiting: 10 leads need you. Swiping goes on at 9.")
    again()
    await card({ hold: { why: "leads", leads: 1, goesOnAt: 0 } })
    expect(text()).toContain("Waiting: 1 lead needs you. Swiping goes on at 0.")
    again()
    await card({ hold: { why: "break", until: new Date(2099, 0, 1, 20, 12) } })
    expect(text()).toContain("On a break until 8:12 PM.")
  })

  it("says when the schedule starts, today or tomorrow", async () => {
    vi.useFakeTimers({ now: new Date(2099, 0, 1, 12, 0), toFake: ["Date"] })
    const waits = { running: false, runningSince: null, startedBy: null }
    await card({ ...waits, startsAt: new Date(2099, 0, 1, 19, 13) })
    expect(text()).toContain("Swiping starts at 7:13 PM.")
    again()
    await card({ ...waits, startsAt: new Date(2099, 0, 2, 19, 4) })
    expect(text()).toContain("Swiping starts tomorrow at 7:04 PM.")
    vi.useRealTimers()
  })
})

/** Task "features/14", part 1. The clock stands on Thursday 1 January 2099. */
describe("days off on the month", () => {
  const mark = vi.fn()
  const month = (daysOff: string[], leads: Parameters<typeof DatesMonth>[0]["leads"] = []) => <DatesMonth leads={leads} daysOff={daysOff} turnTo={null} onOpen={vi.fn()} onMarkDays={mark} />
  const number = (day: string) => host.querySelector(`button[aria-label^="${day}"]`) as HTMLButtonElement
  /** Opened by the keyboard, then one of its lines. */
  const pick = async (day: string, line: string) => {
    await act(async () => number(day).dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })))
    const item = [...document.querySelectorAll('[role="menuitem"]')].find((each) => each.textContent === line) as HTMLElement
    expect(item, line).toBeDefined()
    await act(async () => item.click())
  }
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date(2099, 0, 1, 12, 0), toFake: ["Date"] })
    mark.mockClear()
  })
  afterEach(() => void vi.useRealTimers())

  it("marks a day or the rest of its week as not free, and offers nothing on a day that passed", async () => {
    await mount(month([]))
    await pick("Tuesday, January 6", "Not free this day")
    expect(mark).toHaveBeenLastCalledWith(["2099-01-06"], true)
    await pick("Tuesday, January 6", "Away this week")
    expect(mark).toHaveBeenLastCalledWith(["2099-01-05", "2099-01-06", "2099-01-07", "2099-01-08", "2099-01-09", "2099-01-10", "2099-01-11"], true)
    // This week began before today.
    await pick("Friday, January 2", "Away this week")
    expect(mark).toHaveBeenLastCalledWith(["2099-01-01", "2099-01-02", "2099-01-03", "2099-01-04"], true)
    vi.setSystemTime(new Date(2099, 0, 10, 12, 0))
    await act(async () => root.render(<TooltipProvider key="later">{month([])}</TooltipProvider>))
    expect(number("Friday, January 9")).toBeNull()
    expect(number("Saturday, January 10")).not.toBeNull()
  })

  it("shows a day off beside a date already set on it, and takes the day or the week back", async () => {
    const week = ["2099-01-05", "2099-01-06", "2099-01-07", "2099-01-08", "2099-01-09", "2099-01-10", "2099-01-11"]
    const sofia = { id: "sofia", name: "Sofia", dateAt: new Date(2099, 0, 6, 19, 0), dateAccepted: true } as Parameters<typeof DatesMonth>[0]["leads"][number]
    await mount(month(week, [sofia]))
    const day = host.querySelector('[role="group"][aria-label="Tuesday, January 6: not free, 1 date"]') as HTMLElement
    expect(day.textContent).toBe("6Not freeSofia7:00 PM Sofia")
    await pick("Tuesday, January 6, not free", "Free again")
    expect(mark).toHaveBeenLastCalledWith(["2099-01-06"], false)
    await pick("Tuesday, January 6, not free", "Back this week")
    expect(mark).toHaveBeenLastCalledWith(week, false)
  })
})

/** The left ⋮'s You and Rules tabs over their one store, as the dashboard holds them. */
function YouTab() {
  return <DatingYouTab store={useDatingSettings()} />
}

function RulesTab({ first }: { first: ShownRules }) {
  const [tab, setTab] = useState<ShownRules>(first)
  return <DatingRulesTab store={useDatingSettings()} data={both} tab={tab} onTab={setTab} onChanged={vi.fn()} />
}

describe("the Dating settings", () => {
  it("shows Furthest away, swipes a day and no schedule, and saves a People I know line once it reads", async () => {
    await mount(<YouTab />)
    expect(text()).toContain("Furthest away25 km")
    const row = [...host.querySelectorAll("button")].find((button) => button.textContent?.startsWith("People I know")) as HTMLButtonElement
    await act(async () => row.click())

    const box = document.querySelector("#date-known-people") as HTMLTextAreaElement
    const type = async (value: string) => {
      await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(box, value)
        box.dispatchEvent(new Event("input", { bubbles: true }))
      })
    }
    await type("Sarah")
    // A line still being typed is not wrong yet.
    expect(box.getAttribute("aria-invalid")).toBeNull()
    await act(async () => box.dispatchEvent(new FocusEvent("focusout", { bubbles: true })))
    expect(box.getAttribute("aria-invalid")).toBe("true")
    expect(showErrorToast).toHaveBeenCalledWith('"Sarah" is not a name and an age, such as "Sarah, 31". Ages run from 18 to 99.')
    expect(saved).toHaveLength(0)

    await type("Sarah, 31")
    expect(box.getAttribute("aria-invalid")).toBeNull()
    await act(async () => box.dispatchEvent(new FocusEvent("focusout", { bubbles: true })))
    expect(saved.at(-1)).toMatchObject(["you", { knownPeople: [{ name: "Sarah", age: 31 }] }])
  })

  const opened = async (label: string) => {
    const row = [...host.querySelectorAll("button")].find((button) => button.textContent?.startsWith(label)) as HTMLButtonElement
    await act(async () => row.click())
    // A box that shuts hands the cursor back a moment later, and would shut the next one if that were open already.
    await act(async () => new Promise<void>((done) => setTimeout(done, 5)))
  }
  const typeIn = (box: HTMLTextAreaElement | HTMLInputElement, value: string) =>
    act(async () => {
      Object.getOwnPropertyDescriptor(box instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype, "value")?.set?.call(box, value)
      box.dispatchEvent(new Event("input", { bubbles: true }))
    })
  const leave = (box: HTMLElement) => act(async () => box.dispatchEvent(new FocusEvent("focusout", { bubbles: true })))

  it("saves the words the AI never uses and the evenings, and drops a message it learned from (features/10, parts 2, 8 and 9)", async () => {
    await mount(<YouTab />)
    expect(text()).toContain("Swiping can't start while Looking for is empty.")
    await opened("Words the AI never uses")
    const words = document.querySelector("#date-never-words") as HTMLTextAreaElement
    await typeIn(words, "haha\nvibe check")
    await leave(words)
    expect(saved.at(-1)).toMatchObject(["you", { neverWords: ["haha", "vibe check"] }])
    await opened("Words the AI never uses")

    await opened("Free evenings")
    await act(async () => (document.querySelector("#date-evening-4") as HTMLButtonElement).click())
    expect(saved.at(-1)).toMatchObject(["you", { freeEvenings: [4] }])
    expect(text()).toContain("Free eveningsThu")
    await opened("Free evenings")

    expect(text()).toContain("Learned from2 messages")
    await opened("Learned from")
    expect(document.body.textContent).toContain("To Vera on Tinder")
    await act(async () => (document.querySelector('[aria-label="Drop \\"ha, deal\\""]') as HTMLButtonElement).click())
    expect(learned).toEqual(["see you there"])
    // Undo stands in its place, and it comes back with the same words (features/13, part 15).
    expect(document.body.textContent).toContain("Deleted")
    await act(async () => (document.querySelector('[aria-label="Undo, and learn from \\"ha, deal\\" again"]') as HTMLButtonElement).click())
    expect(learned).toContain("ha, deal")
    expect(document.querySelector('[aria-label="Drop \\"ha, deal\\""]')).not.toBeNull()
  })

  it("saves the afternoons, a usual time once its box shuts, and Pause swiping at (features/14, parts 2 and 6)", async () => {
    await mount(<YouTab />)
    await opened("Free afternoons")
    expect(document.querySelector("#date-afternoon-3")).toBeNull()
    await act(async () => (document.querySelector("#date-afternoon-6") as HTMLButtonElement).click())
    expect(saved.at(-1)).toMatchObject(["you", { freeAfternoons: [6] }])
    expect(text()).toContain("Free afternoonsSat")
    await opened("Free afternoons")

    // On the way to 7:30 PM the box holds 7:30 AM, which is no evening.
    vi.mocked(showErrorToast).mockClear()
    await opened("Usual evening time")
    const time = document.querySelector("#date-usual-evening") as HTMLInputElement
    const before = saved.length
    await typeIn(time, "07:30")
    await act(async () => new Promise<void>((done) => setTimeout(done, 750)))
    expect(saved).toHaveLength(before)
    expect(showErrorToast).not.toHaveBeenCalled()
    await typeIn(time, "19:30")
    await opened("Usual evening time")
    expect(text()).toContain("Usual evening time7:30 PM")
    await act(async () => new Promise<void>((done) => setTimeout(done, 750)))
    expect(saved.at(-1)).toMatchObject(["you", { usualEveningTime: "19:30" }])

    act(() => root.unmount())
    host.remove()
    await mount(<RulesTab first="tinder" />)
    expect(text()).toContain("Pause swiping atNo limit")
    await opened("Pause swiping at")
    const number = document.querySelector("#date-pause-swiping") as HTMLInputElement
    await typeIn(number, "10")
    await leave(number)
    expect(saved.at(-1)).toEqual(["pause", 10])
    expect(text()).toContain("Pause swiping at10 leads waiting")
  })

  it("saves the People I know that read, and keeps the line that does not in the box, also once it was shut (features/13, part 12)", async () => {
    await mount(<YouTab />)
    await opened("People I know")
    const box = () => document.querySelector("#date-known-people") as HTMLTextAreaElement
    await typeIn(box(), "Sarah, 31\nMaya\nLena, 28\nIris, 40")
    // Shut with no click outside the field first.
    await opened("People I know")
    expect(saved.at(-1)).toMatchObject(["you", { knownPeople: [{ name: "Sarah", age: 31 }, { name: "Lena", age: 28 }, { name: "Iris", age: 40 }] }])
    expect(showErrorToast).toHaveBeenLastCalledWith(expect.stringContaining('"Maya" is not a name and an age'))
    await opened("People I know")
    expect(box().value).toContain("Maya")
    expect(document.body.textContent).toContain('"Maya" is not a name and an age')
    await typeIn(box(), "Sarah, 31\nMaya, 30\nLena, 28\nIris, 40")
    await leave(box())
    expect(saved.at(-1)).toMatchObject(["you", { knownPeople: [{ name: "Sarah" }, { name: "Maya", age: 30 }, { name: "Lena" }, { name: "Iris" }] }])
    expect(box().getAttribute("aria-invalid")).toBeNull()
  })

  it("takes both ends of Reply after before it checks them, and refuses a pair that is wrong when the box shuts (features/13, part 28)", async () => {
    await mount(<RulesTab first="tinder" />)
    const field = (end: "min" | "max") => document.querySelector(`input[id$="-delay-${end}"]`) as HTMLInputElement
    // Enter saves at once, as a pause in typing does a moment later.
    const enter = (box: HTMLElement) => act(async () => void box.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })))
    await opened("Reply after")
    vi.mocked(showErrorToast).mockClear()
    const before = saved.length
    await typeIn(field("min"), "100")
    await enter(field("min"))
    expect(showErrorToast).not.toHaveBeenCalled()
    expect(saved).toHaveLength(before)
    await typeIn(field("max"), "120")
    await enter(field("max"))
    expect(showErrorToast).not.toHaveBeenCalled()
    expect(saved.at(-1)).toMatchObject(["rules", "tinder", { replyDelayMin: 100, replyDelayMax: 120 }])
    await typeIn(field("max"), "90")
    await enter(field("max"))
    expect(showErrorToast).not.toHaveBeenCalled()
    await opened("Reply after")
    expect(showErrorToast).toHaveBeenCalledWith(expect.stringContaining("shortest"))
    expect(saved.at(-1)).toMatchObject(["rules", "tinder", { replyDelayMin: 100, replyDelayMax: 120 }])
  })

  it("takes Likes a day as a number or as no limit (features/10, part 21)", async () => {
    await mount(<RulesTab first="tinder" />)
    expect(text()).toContain("Likes a dayNo limit")
    expect(text()).toContain("Second swiping hoursNo second time")
    expect(text()).toContain("Suggest a date after4 messages each")
    await opened("Likes a day")
    const box = document.querySelector("#date-likes-day") as HTMLInputElement
    await typeIn(box, "40")
    await leave(box)
    expect(saved.at(-1)).toMatchObject(["rules", "tinder", { likesPerDay: 40 }])
    await typeIn(box, "0")
    await leave(box)
    expect(showErrorToast).toHaveBeenLastCalledWith(expect.stringContaining("Enter a whole number from 1 to 2000"))
    await typeIn(box, "")
    await leave(box)
    expect(saved.at(-1)).toMatchObject(["rules", "tinder", { likesPerDay: null }])
  })

  it("keeps each swiping window on one row, with Start and End in its box and one click to clear it (features/11, part 26)", async () => {
    const { loadDatingSettings } = await import("@/lib/api/dating/settings")
    const read = await loadDatingSettings()
    const rules = read.rules.tinder as DatingRules
    const kept = { scheduleStart: rules.scheduleStart, scheduleEnd: rules.scheduleEnd }
    Object.assign(rules, { scheduleStart: 19, scheduleEnd: 22 })
    try {
      await mount(<RulesTab first="tinder" />)
      expect(text()).toContain("Swiping hours7:00 PM to 10:00 PM")
      expect(text()).toContain("Second swiping hoursNo second time")
      await opened("Swiping hours")
      expect(document.querySelector("#date-hours-1-start")?.textContent).toBe("7:00 PM")
      expect(document.querySelector("#date-hours-1-end")?.textContent).toBe("10:00 PM")
      const clear = [...document.querySelectorAll("button")].find((button) => button.textContent === "Clear these hours") as HTMLButtonElement
      await act(async () => clear.click())
      expect(saved.at(-1)).toMatchObject(["rules", "tinder", { scheduleStart: null, scheduleEnd: null }])
      expect(text()).toContain("Swiping hoursNo schedule")
    } finally {
      Object.assign(rules, kept)
    }
  })

  it("shows the swipes a day and that there is no schedule on the Rules tab, and each app's own on its own set", async () => {
    await mount(<RulesTab first="tinder" />)
    expect(text()).toContain("Monthly cap$20")
    expect(text()).toContain("Swipes a day150")
    expect(text()).toContain("No schedule: swiping runs when you click Start swiping.")
    const pill = [...host.querySelectorAll('[role="tab"]')].find((tab) => tab.textContent === "Facebook Dating") as HTMLElement
    await act(async () => pill.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 })))
    expect(text()).toContain("Swipes a day50")
    expect(text()).toContain("Monthly cap$20")
  })
})
