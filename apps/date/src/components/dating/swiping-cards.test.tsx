// @vitest-environment jsdom
import { act, useState } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"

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
      you: { ...DEFAULT_DATING_YOU, spendCapDollars: 20 },
      rules: { tinder: DEFAULT_DATING_RULES, facebook: { ...DEFAULT_DATING_RULES, swipesPerDay: 50, swipesPerHour: 20 } },
    }),
    saveDatingYouNow: keep("you"),
    saveSpendCapNow: keep("cap"),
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
}))

import { DatesMonth } from "@/components/dating/dates-month"
import { AppsBlock, DatingBlocksProvider, NeedsYouBlock, PhoneBlock, type DatingBlocks } from "@/components/dating/dating-blocks"
import { DatingOverview } from "@/components/dating/dating-overview"
import { DatingRulesTab, DatingYouTab, useDatingSettings } from "@/components/dating/dating-settings"
import { AiDetails, SwipingDetails } from "@/components/dating/phone-panel"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { DatingDashboard } from "@/lib/api/dating/dashboard"
import { buildLeads, type LeadCard } from "@/lib/dating/leads"
import type { DatingApp } from "@/lib/dating/options"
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
  everythingPaused: false,
  everythingPausedUntil: "",
  filledIn: { lookingFor: true, aboutMe: true },
  usualPlaces: [],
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
  secondLook: [],
  compare: { rows: [], moveHours: null },
  likeLines: [],
  chatEnds: { total: 0, ends: [], suggestions: [] },
  passReasons: { total: 0, reasons: [] },
  hours: [],
  openerLean: null,
  calendarConnected: false,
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
        <SwipingDetails data={dashboard} app={tinder} />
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

  it("says why the schedule starts nothing while Looking for is empty", async () => {
    const empty = { ...dashboard, filledIn: { lookingFor: false, aboutMe: true } }
    const stopped = { ...tinder, running: false, runningSince: null, startedBy: null }
    await mount(
      <div>
        <SwipingDetails data={empty} app={stopped} />
        <SwipingDetails data={empty} app={{ ...stopped, rules: { ...tinder.rules, windows: [] } }} />
        <SwipingDetails data={dashboard} app={stopped} />
      </div>
    )
    expect(text().match(/The schedule can't start swiping while Looking for is empty/g)).toHaveLength(1)
    expect(text().match(/Swiping can't start while Looking for is empty/g)).toHaveLength(1)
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
    expect(text()).toContain("21:0012 per 100 likes")
    expect(text()).toContain("22:004 likes, not enough yet")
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
    const button = [...host.querySelectorAll("button")].find((item) => item.textContent?.trim() === "Change hours") as HTMLButtonElement
    await act(async () => button.click())
    expect(hours).toHaveBeenCalledWith("facebook")
  })
})

/** The blocks' values, as the dashboard hands them down. */
function blocksFor(data: DatingDashboard, change: Partial<DatingBlocks> = {}): DatingBlocks {
  return {
    data,
    section: "all",
    onPickSection: vi.fn(),
    widgetCount: 5,
    sectionCounts: { all: 0, matches: 0, dates: 0 },
    sections: { hidden: [], order: [] },
    onHiddenSectionsChange: vi.fn(),
    onSectionOrderChange: vi.fn(),
    group: undefined,
    onGroup: vi.fn(),
    openId: undefined,
    onOpen: vi.fn(),
    app: undefined,
    onPickApp: vi.fn(),
    onAddApp: vi.fn(),
    onDeleteApp: vi.fn(),
    onPause: vi.fn(),
    busy: null,
    news: null,
    onSecondLookLike: vi.fn(),
    ...change,
  }
}

describe("the apps on the Dating dashboard", () => {
  const blocks = (element: React.ReactElement, data: DatingDashboard, change: Partial<DatingBlocks> = {}) => mount(<DatingBlocksProvider value={blocksFor(data, change)}>{element}</DatingBlocksProvider>)
  const row = (name: string) => [...host.querySelectorAll("button")].find((button) => button.textContent?.trim().startsWith(name)) as HTMLButtonElement

  it("lists each app with what waits there, picks the narrowed one, and narrows on a click", async () => {
    const pick = vi.fn()
    await blocks(<AppsBlock />, { ...both, apps: [tinder, { ...facebook, paused: true }] }, { app: "tinder", onPickApp: pick })
    expect(row("Tinder").textContent).toBe("Tinder1")
    expect(text()).toContain("Paused")
    expect(row("Tinder").getAttribute("aria-current")).toBe("true")
    expect(row("Facebook Dating").getAttribute("aria-current")).not.toBe("true")
    await act(async () => row("Facebook Dating").click())
    expect(pick).toHaveBeenCalledWith("facebook")
  })

  it("offers Add an app only while there is one left to add", async () => {
    const add = vi.fn()
    await blocks(<AppsBlock />, dashboard, { onAddApp: add })
    await act(async () => row("Add an app").click())
    expect(add).toHaveBeenCalled()
    await act(async () =>
      root.render(
        <TooltipProvider>
          <DatingBlocksProvider value={blocksFor(both)}>
            <AppsBlock />
          </DatingBlocksProvider>
        </TooltipProvider>
      )
    )
    expect(text()).not.toContain("Add an app")
  })

  it("marks whose app each lead is on in Needs you, and only once there are two apps", async () => {
    await blocks(<NeedsYouBlock />, both)
    expect(text()).toContain("Ana")
    const marks = () => [...host.querySelectorAll(".sr-only")].map((mark) => mark.textContent?.trim()).filter((mark) => mark === "Tinder" || mark === "Facebook Dating")
    expect(marks().sort()).toEqual(["Facebook Dating", "Facebook Dating", "Tinder"])
    act(() => root.unmount())
    host.remove()
    await blocks(<NeedsYouBlock />, { ...both, apps: [tinder] })
    expect(text()).toContain("Ana")
    expect(marks()).toEqual([])
  })

  it("says what is paused under the phone, with a Resume of its own", async () => {
    const pause = vi.fn()
    await blocks(<PhoneBlock />, { ...both, apps: [{ ...tinder, paused: true }, facebook] }, { onPause: pause })
    expect(text()).toContain("swiping Tinder, 47 of 150")
    await act(async () => row("Resume").click())
    expect(pause).toHaveBeenCalledWith("tinder", false)
  })

  it("says until when a pause lasts, and what came since the last look, above Needs you (features/10, parts 23 and 26)", async () => {
    await blocks(<PhoneBlock />, { ...both, apps: [{ ...tinder, paused: true, pausedUntil: "2099-01-05" }, facebook] })
    expect(text()).toContain("Tinder is paused until Mon 5 Jan.")
    act(() => root.unmount())
    host.remove()
    await blocks(<NeedsYouBlock />, both, { news: { since: new Date(), matches: 2, replies: 1, dates: 0 } })
    expect(text()).toMatch(/^Since .*: 2 matches, 1 reply\./)
  })

  it("says everything is paused once, with Resume everything", async () => {
    const pause = vi.fn()
    await blocks(<PhoneBlock />, { ...both, everythingPaused: true, apps: [{ ...tinder, paused: true }, facebook] }, { onPause: pause })
    expect(host.querySelectorAll("button").length).toBe(2)
    await act(async () => row("Resume everything").click())
    expect(pause).toHaveBeenCalledWith("everything", false)
  })
})

describe("the month on Dates", () => {
  it("writes each date in its day, opens on the month of the next one, and opens the lead on a press", async () => {
    const open = vi.fn()
    const lead = (id: string, name: string, dateAt: Date | null, dateAccepted = true) =>
      ({ id, name, dateAt, dateAccepted }) as Parameters<typeof DatesMonth>[0]["leads"][number]
    await mount(
      <DatesMonth
        leads={[lead("sofia", "Sofia", new Date(2099, 0, 14, 19, 0)), lead("noor", "Noor", null), lead("amara", "Amara", new Date(2099, 0, 20, 18, 0), false)]}
        onOpen={open}
      />
    )
    expect(text()).toContain("January 2099 · 1 date")
    const day = host.querySelector('[aria-label$="January 14: 1 date"]') as HTMLElement
    expect(day.textContent).toContain("7:00 PM Sofia")
    expect(text()).not.toContain("Amara")
    await act(async () => (day.querySelector("button") as HTMLButtonElement).click())
    expect(open).toHaveBeenCalledWith("sofia")
  })
})

/** The left ⋮'s You and Rules tabs over their one store, as the dashboard holds them. */
function YouTab() {
  return <DatingYouTab store={useDatingSettings()} />
}

function RulesTab({ first }: { first: DatingApp }) {
  const [app, setApp] = useState<DatingApp>(first)
  return <DatingRulesTab store={useDatingSettings()} apps={["tinder", "facebook"]} app={app} onApp={setApp} />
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
    expect(box.getAttribute("aria-invalid")).toBe("true")
    await act(async () => box.dispatchEvent(new FocusEvent("focusout", { bubbles: true })))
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
    expect(text()).toContain("Learned from1 message")
  })

  it("takes Likes a day as a number or as no limit (features/10, part 21)", async () => {
    await mount(<RulesTab first="tinder" />)
    expect(text()).toContain("Likes a dayNo limit")
    expect(text()).toContain("And fromNo second time")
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
