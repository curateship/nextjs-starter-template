// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const api = vi.hoisted(() => ({
  loadAwardForEdit: vi.fn(),
  saveAward: vi.fn(),
  loadAwardOpeningEmails: vi.fn(),
  changeAwardsStatus: vi.fn(),
  showErrorToast: vi.fn(),
}))
vi.mock("@/lib/api/directory/awards", () => ({ ...api, getAwardErrorMessage: () => "It was not saved." }))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: api.showErrorToast, dismissErrorToast: vi.fn() }))
vi.mock("@/components/shared/three-panel/list-tabs", () => ({ ListTabs: () => null }))
vi.mock("@/lib/nav/list-search", async (original) => ({
  ...(await original<object>()),
  useListSearchNavigate: () => vi.fn(),
  useListSort: () => vi.fn(),
  useOpenRecord: () => vi.fn(),
}))

import type * as React from "react"

import { VotesSection } from "@/components/directory/listings-dashboard/sections/votes-section"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { AwardForEdit } from "@/lib/api/directory/awards"

/** The open award asks before voting ends, and before it is published half done (task polish/21, Parts 1 and 10). */

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
Element.prototype.scrollIntoView = vi.fn()
Element.prototype.hasPointerCapture = () => false
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

const PATIOS = { id: "patios", name: "Patios", slug: "patios", parentId: null, displayOrder: 0, listingCount: 3 }

function record(changes: Partial<AwardForEdit["award"]> = {}, more: Partial<AwardForEdit> = {}): AwardForEdit {
  return {
    award: {
      id: "a1",
      title: "Best of Toronto",
      slug: "best",
      intro: "",
      status: "published",
      opensDate: "2026-12-01",
      opensTime: "09:00",
      closesDate: "2026-12-31",
      closesTime: "20:00",
      publishedAt: new Date("2026-11-20T12:00:00Z"),
      resultsAt: null,
      createdAt: new Date("2026-11-20T12:00:00Z"),
      updatedAt: new Date("2026-11-20T12:00:00Z"),
      ...changes,
    },
    stage: "open",
    timeZone: "America/Toronto",
    started: true,
    questions: [{ id: "q1", title: "Best patio", categoryId: "patios", categoryName: "Patios", ballot: 3 }],
    results: null,
    voters: null,
    ...more,
  }
}

let root: Root
let host: HTMLDivElement
beforeEach(() => {
  // Noon in Toronto on 10 December, while voting is open.
  vi.useFakeTimers({ now: new Date("2026-12-10T17:00:00Z") })
  vi.clearAllMocks()
  window.localStorage.clear()
  api.saveAward.mockResolvedValue({})
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  document.body.innerHTML = ""
  vi.useRealTimers()
})

let opened = 0
async function open(award: AwardForEdit, awards: object[] = []) {
  // The panel keeps each award it has read, so every test opens its own.
  const id = `award-${++opened}`
  api.loadAwardForEdit.mockResolvedValue(award)
  await act(async () =>
    root.render(
      <TooltipProvider>
        <VotesSection
          data={{ awards: awards as never, total: awards.length, page: 1, pageSize: 50, today: "2026-12-29" }}
          categories={[PATIOS] as unknown as React.ComponentProps<typeof VotesSection>["categories"]}
          search={{ open: id } as React.ComponentProps<typeof VotesSection>["search"]}
          frame={(panels) => (
            <>
              {panels.middle}
              {panels.right?.content}
              {panels.windows}
            </>
          )}
          onChanged={async () => undefined}
        />
      </TooltipProvider>
    )
  )
}

const box = (id: string) => document.getElementById(id) as HTMLInputElement
const type = (id: string, value: string) =>
  act(async () => {
    box(id).focus()
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(box(id), value)
    box(id).dispatchEvent(new Event("input", { bubbles: true }))
  })
const leave = (id: string) => act(async () => box(id).blur())
const pause = () => act(async () => vi.advanceTimersByTimeAsync(1000))
const button = (name: string) =>
  [...document.querySelectorAll("button")].filter((each) => !each.closest("[inert]") && each.textContent?.trim() === name).at(-1)!
const click = (name: string) => act(async () => button(name).click())
/** A line of the record, by its name. */
const line = (label: string) =>
  [...document.querySelectorAll<HTMLElement>("[data-slot=property-rows] button")].find((each) => each.textContent?.startsWith(label))!
const openLine = (label: string) => act(async () => line(label).click())
/** The question that is up, never a line's own box. */
const question = () => document.querySelector("[role=dialog] h2")?.closest("[role=dialog]") ?? null
/** Types the name in its line's box, then shuts the box. */
async function rename(value: string) {
  await openLine("Name")
  await type(document.querySelector("[role=dialog] input")!.id, value)
  await openLine("Name")
}
/** The words that stop the save. */
const stops = () => line("Changes")?.textContent ?? ""
const lastSave = () => api.saveAward.mock.lastCall?.[0]

it("saves a later closing time with no question", async () => {
  await open(record())
  await openLine("Closes")
  await type("award-closes-time", "21:00")
  await leave("award-closes-time")
  await pause()
  expect(question()).toBeNull()
  expect(lastSave()).toMatchObject({ closesTime: "21:00", endsVotingAt: null })
})

it("holds a closing time that has gone until it is confirmed", async () => {
  await open(record({ closesDate: "2026-12-10" }))
  await openLine("Closes")
  // 20:00 to 10:30, by way of 01:00.
  for (const passing of ["01:00", "10:00", "10:30"]) {
    await type("award-closes-time", passing)
    await pause()
  }
  expect(api.saveAward).not.toHaveBeenCalled()
  expect(question()).toBeNull()

  await leave("award-closes-time")
  expect(question()!.textContent).toContain("End voting in Best of Toronto now?")
  expect(question()!.textContent).toContain("10:30 AM on Thursday, December 10, 2026 has already gone")
  await pause()
  expect(api.saveAward).not.toHaveBeenCalled()

  await click("Cancel")
  await openLine("Closes")
  expect(box("award-closes-time").value).toBe("20:00")
  await pause()
  expect(api.saveAward).not.toHaveBeenCalled()

  await type("award-closes-time", "10:30")
  await leave("award-closes-time")
  api.loadAwardForEdit.mockResolvedValue(record({ resultsAt: new Date() }, { stage: "closed", results: [], voters: 0 }))
  await click("End voting")
  await pause()
  expect(lastSave()).toMatchObject({ closesDate: "2026-12-10", closesTime: "10:30", endsVotingAt: "2026-12-10T10:30" })
  // Read again, so the panel says voting closed and its closing time locks.
  expect(document.body.textContent).toContain("Closed")
  expect(line("Closes")).toBeUndefined()
})

it("marks a closing day before the opening one, and saves once it is right", async () => {
  await open(record({ opensDate: "2026-12-20" }, { stage: "upcoming", started: false }))
  await rename("Best of the Beaches")
  await openLine("Opens")
  await type("award-opens-time", "09:00")
  await pause()
  expect(lastSave()).toMatchObject({ title: "Best of the Beaches" })
  api.saveAward.mockClear()

  await act(async () => root.unmount())
  root = createRoot(host)
  await open(record({ opensDate: "2026-12-31", opensTime: "21:00" }, { stage: "upcoming", started: false }))
  expect(stops()).toContain("It closes before it opens")
  await rename("Best of the Beaches")
  await pause()
  expect(api.saveAward).not.toHaveBeenCalled()
  expect(api.showErrorToast).not.toHaveBeenCalled()
  // The red words go to the line that fixes it.
  await openLine("Changes")
  expect(document.getElementById("award-closes-time-problem")!.textContent).toBe("Voting has to close after it opens.")
  expect(box("award-closes-time").getAttribute("aria-invalid")).toBe("true")
  await type("award-closes-time", "23:00")
  await leave("award-closes-time")
  await pause()
  expect(document.getElementById("award-closes-time-problem")).toBeNull()
  expect(lastSave()).toMatchObject({ title: "Best of the Beaches", closesTime: "23:00" })
})

it("asks on Enter without the key press answering the question", async () => {
  await open(record({ closesDate: "2026-12-10" }))
  await openLine("Closes")
  await type("award-closes-time", "10:30")
  const press = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })
  box("award-closes-time").focus()
  await act(async () => void box("award-closes-time").dispatchEvent(press))
  await pause()
  expect(question()!.textContent).toContain("End voting in Best of Toronto now?")
  expect(press.defaultPrevented).toBe(true)
  expect(api.saveAward).not.toHaveBeenCalled()
})

it("still asks before ending voting after a closing time in the wrong order", async () => {
  await open(record({ opensDate: "2026-12-10", closesDate: "2026-12-10" }))
  await openLine("Closes")
  await type("award-closes-time", "08:00")
  await leave("award-closes-time")
  await pause()
  expect(document.getElementById("award-closes-time-problem")).not.toBeNull()
  expect(api.saveAward).not.toHaveBeenCalled()
  // 10:30 is after it opened and has gone, so it would end voting.
  await type("award-closes-time", "10:30")
  await leave("award-closes-time")
  await pause()
  expect(question()!.textContent).toContain("End voting in Best of Toronto now?")
  expect(api.saveAward).not.toHaveBeenCalled()
})

it("asks before Unpublish while voting is open, and not before or after", async () => {
  await open(record())
  await click("Unpublish")
  expect(question()!.textContent).toContain("Unpublish Best of Toronto?")
  await click("Cancel")
  await pause()
  expect(api.saveAward).not.toHaveBeenCalled()
  await click("Unpublish")
  await click("Unpublish")
  await pause()
  expect(lastSave()).toMatchObject({ status: "draft" })

  await open(record({ opensDate: "2026-12-20" }, { stage: "upcoming", started: false }))
  await click("Unpublish")
  expect(question()).toBeNull()
})

it("names each question with no category and marks its box", async () => {
  const questions = [
    { id: "q1", title: "Best patio", categoryId: "patios", categoryName: "Patios", ballot: 3 },
    { id: "q2", title: "Best brunch", categoryId: null, categoryName: null, ballot: 0 },
  ]
  await open(record({ status: "draft", opensDate: "2026-12-20" }, { stage: "upcoming", started: false, questions }))
  expect(document.body.textContent).not.toContain("until it has a category")
  await click("Publish")
  expect(api.showErrorToast).toHaveBeenCalledWith("Pick a category for Best brunch before publishing.")
  expect(line("Best brunch").textContent).toContain("No category")
  await openLine("Best brunch")
  const marked = box("award-question-q2-category")
  expect(marked.getAttribute("aria-invalid")).toBe("true")
  expect(document.getElementById(marked.getAttribute("aria-describedby")!)!.textContent).toBe("Pick a category")
  await pause()
  expect(api.saveAward).not.toHaveBeenCalled()

  // One published that way before still opens, says so, and saves.
  await open(record({ opensDate: "2026-12-20" }, { stage: "upcoming", started: false, questions }))
  await openLine("Best brunch")
  expect(document.body.textContent).toContain("Left off the award's page until it has a category.")
  await openLine("Best brunch")
  await rename("Best of the year")
  await pause()
  expect(lastSave()).toMatchObject({ title: "Best of the year", status: "published" })
})

it("publishes an award taken down mid-vote with one question that has a category", async () => {
  await open(
    record(
      { status: "draft" },
      {
        questions: [
          { id: "q1", title: "Best patio", categoryId: "patios", categoryName: "Patios", ballot: 3 },
          { id: "q2", title: "Best brunch", categoryId: null, categoryName: null, ballot: 0 },
        ],
      }
    )
  )
  await click("Publish")
  await pause()
  expect(api.showErrorToast).not.toHaveBeenCalled()
  expect(lastSave()).toMatchObject({ status: "published" })
})

it("counts a question's letters, and Remove takes away the one that is open (task polish/38, Part 30)", async () => {
  await open(
    record({ status: "draft", opensDate: "2026-12-20" }, {
      started: false,
      stage: "upcoming",
      questions: [
        { id: "q1", title: "Best patio", categoryId: "patios", categoryName: "Patios", ballot: 3 },
        { id: "q2", title: "", categoryId: "patios", categoryName: "Patios", ballot: 3 },
      ],
    })
  )
  await openLine("Best patio")
  expect(document.body.textContent).toMatch(/10\/\d+/)
  expect(document.body.textContent).toContain("3 places on the ballot now.")
  await openLine("Best patio")
  // One with no name stops the save, and the red words open it.
  expect(stops()).toContain("Name every question to save")
  await openLine("Changes")
  expect(document.activeElement).toBe(box("award-question-q2"))
  await click("Remove question")
  await pause()
  expect(lastSave().questions).toEqual([{ id: "q1", title: "Best patio", categoryId: "patios" }])
})

it("takes an award down with no question once its voting was ended here", async () => {
  await open(record({ closesDate: "2026-12-10" }))
  await openLine("Closes")
  await type("award-closes-time", "10:30")
  await leave("award-closes-time")
  await click("End voting")
  await pause()
  await click("Unpublish")
  expect(question()).toBeNull()
  await pause()
  expect(lastSave()).toMatchObject({ status: "draft" })
})

it("puts the saved closing time back on Cancel after the box was emptied on the way", async () => {
  await open(record({ closesDate: "2026-12-10" }))
  await openLine("Closes")
  await type("award-closes-time", "")
  await type("award-closes-time", "10:30")
  await leave("award-closes-time")
  await click("Cancel")
  await pause()
  expect(stops()).not.toContain("closes")
  await openLine("Closes")
  expect(box("award-closes-time").value).toBe("20:00")
  expect(document.getElementById("award-closes-time-problem")).toBeNull()
  expect(api.saveAward).not.toHaveBeenCalled()
})

const row = (id: string, status: "draft" | "published") => ({
  ...record({ id, title: `Award ${id}`, slug: id, status }).award,
  questions: 1,
  stage: "upcoming" as const,
})

it("says how many owners are emailed before Select publishes, and which stayed a draft (task polish/40, Part 100)", async () => {
  api.loadAwardOpeningEmails.mockResolvedValue(4)
  api.changeAwardsStatus.mockResolvedValue({ done: ["r1"], same: [], kept: [{ id: "r2", reason: "it has no question with a category" }] })
  await open(record(), [row("r1", "draft"), row("r2", "draft")])
  await act(async () => document.querySelector<HTMLElement>("[aria-label='Mass select']")!.click())
  for (const box of document.querySelectorAll<HTMLElement>("tbody [data-slot=checkbox]")) await act(async () => box.click())
  await click("2 selected")
  await click("Publish")
  await pause()
  expect(api.loadAwardOpeningEmails).toHaveBeenCalledWith(["r1", "r2"])
  expect(question()!.textContent).toContain("Publish 2 awards?")
  expect(question()!.textContent).toContain("4 owners get an email when voting opens")
  expect(api.changeAwardsStatus).not.toHaveBeenCalled()
  await click("Publish 2 awards")
  await pause()
  expect(api.changeAwardsStatus).toHaveBeenCalledWith(["r1", "r2"], "published")
  expect(api.showErrorToast).toHaveBeenCalledWith(expect.stringContaining("Award r2"))
})
