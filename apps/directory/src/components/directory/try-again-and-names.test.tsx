// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const doors = vi.hoisted(() => ({
  loadDirectorySettings: vi.fn(),
  loadCategories: vi.fn(),
  loadComparedRealEstate: vi.fn(),
  deleteMySavedList: vi.fn(),
  renameMySavedList: vi.fn(),
  saveBrowseSettings: vi.fn(),
  loadMyApplicants: vi.fn(),
}))
const went = vi.hoisted(() => ({ search: vi.fn() }))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: vi.fn(), dismissErrorToast: vi.fn(), useErrorToast: vi.fn() }))
vi.mock("@/lib/api/directory/settings", () => ({
  loadDirectorySettings: doors.loadDirectorySettings,
  saveBrowseSettings: doors.saveBrowseSettings,
  getDirectorySettingsErrorMessage: () => "It was not saved.",
  getClearPublicPagesErrorMessage: () => "It was not cleared.",
}))
vi.mock("@/lib/api/directory/geocoding-settings", () => ({}))
vi.mock("@/lib/api/directory/categories", () => ({ loadCategories: doors.loadCategories }))
vi.mock("@/lib/api/content/pages", () => ({ requirePageVisible: vi.fn() }))
vi.mock("@/lib/api/real-estate/public", () => ({ loadComparedRealEstate: doors.loadComparedRealEstate }))
vi.mock("@/lib/api/real-estate/saves", () => ({ removePropertyFromSaved: vi.fn() }))
vi.mock("@/lib/api/directory/saves", () => ({
  deleteMySavedList: doors.deleteMySavedList,
  renameMySavedList: doors.renameMySavedList,
  getSaveErrorMessage: () => "It was not saved.",
}))
vi.mock("@/lib/api/jobs/owner", () => ({
  loadMyApplicants: doors.loadMyApplicants,
  getOwnerJobErrorMessage: () => "It could not be read.",
}))
vi.mock("@/components/directory-people/people-settings-card", () => ({ PeopleSettingsCard: () => null }))
vi.mock("@/components/real-estate/real-estate-settings-card", () => ({ RealEstateSettingsCard: () => null }))
vi.mock("@/components/real-estate/real-estate-mail-card", () => ({ RealEstateMailCard: () => null }))
vi.mock("@/components/real-estate/public/real-estate-compare", () => ({ useCompareList: () => ({ ids: ["p1"] }) }))
vi.mock("@/components/real-estate/public/real-estate-cards", () => ({ RealEstatePlainHero: () => null }))
vi.mock("@/components/directory/public/directory-breadcrumbs", () => ({ DirectoryBreadcrumbs: () => null }))
vi.mock("@/components/directory/public/directory-error", () => ({ DirectoryRouteError: () => null }))
vi.mock("@/components/directory/public/directory-frame", () => ({
  DirectoryFrame: ({ children }: { children: React.ReactNode }) => <main>{children}</main>,
}))
vi.mock("@/lib/nav/list-search", async (original) => ({
  ...(await original<typeof import("@/lib/nav/list-search")>()),
  useListSearchNavigate: () => went.search,
}))
vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<typeof import("@tanstack/react-router")>()),
  Link: ({ children }: { children: React.ReactNode }) => <a href="/">{children}</a>,
  useRouter: () => ({ invalidate: vi.fn() }),
}))

import type * as React from "react"

import { useOpenFirstRow } from "@/components/directory/listings-dashboard/section-parts"
import { SavedListings } from "@/components/directory/saved-listings"
import { OwnerApplicantsDialog } from "@/components/jobs/owner-applicants-dialog"
import { DirectorySettings } from "@/components/settings/directory-settings"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { SavedCollection } from "@/lib/api/directory/saves"
import { Route as CompareRoute } from "@/routes/real-estate_.compare"

/** The rest of task polish/18: Parts 17 (the open row), 35, 36 and 39. */

let root: Root
beforeEach(() => {
  ;(globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  const host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  document.body.innerHTML = ""
  vi.resetAllMocks()
})

const draw = (node: React.ReactNode) => act(async () => root.render(<TooltipProvider>{node}</TooltipProvider>))
const text = () => document.body.textContent ?? ""
const click = (label: string) =>
  act(async () => {
    const found = [...document.querySelectorAll("button")].find(
      (each) => (each.getAttribute("aria-label") ?? each.textContent?.trim()) === label
    )
    if (!found) throw new Error(`No "${label}" button`)
    found.click()
  })

describe("a failed load", () => {
  it("in Settings, Directory says so and reads it again", async () => {
    doors.loadCategories.mockResolvedValue([])
    doors.loadDirectorySettings.mockRejectedValue(new Error("down"))
    await draw(<DirectorySettings />)
    expect(text()).toContain("The directory settings could not be loaded.")
    expect(text()).not.toContain("Loading directory settings…")
    await click("Try again")
    expect(doors.loadDirectorySettings).toHaveBeenCalledTimes(2)
  })

  it("on Compare says so and reads the same properties again", async () => {
    vi.spyOn(CompareRoute, "useLoaderData").mockReturnValue({ site: { name: "Eat Drink Toronto" } } as never)
    const Compare = CompareRoute.options.component as React.ComponentType
    doors.loadComparedRealEstate.mockRejectedValue(new Error("down"))
    await draw(<Compare />)
    expect(text()).toContain("The properties could not be read.")
    await click("Try again")
    expect(doors.loadComparedRealEstate.mock.calls).toEqual([[["p1"]], [["p1"]]])
  })
})

describe("a saved list", () => {
  it("is named before it is deleted", async () => {
    const list: SavedCollection = {
      id: "l1",
      name: "Homes near the park",
      isPublic: false,
      siteId: "s1",
      siteName: "Eat Drink Toronto",
      siteUrl: "http://site.test",
      profileUrl: "http://site.test/@sam",
      items: [],
      properties: [],
      people: [],
      places: [],
    }
    await draw(<SavedListings initial={[list]} mail={[]} directoryOn />)
    await click("Delete Homes near the park")
    expect(document.querySelector('[data-slot="dialog-title"]')?.textContent).toBe('Delete "Homes near the park"?')
    expect(text()).toContain("Whatever was saved in it is not changed.")
  })
})

describe("a job's applicants", () => {
  it("are written to with the job and the place as the subject", async () => {
    doors.loadMyApplicants.mockResolvedValue({
      job: { id: "j1", title: "Line cook" },
      applicants: [
        {
          id: "a1",
          jobId: "j1",
          jobTitle: "Line cook",
          placeName: "Bar Ama",
          name: "Theo Grant",
          email: "theo@example.test",
          note: "",
          question: "",
          answer: "",
          resume: null,
          stage: "new",
          refusalSentAt: null,
          createdAt: new Date("2026-12-20T15:00:00Z"),
        },
      ],
    })
    await draw(<OwnerApplicantsDialog jobId="j1" onClose={vi.fn()} />)
    expect(document.querySelector("a")?.getAttribute("href")).toBe("mailto:theo@example.test?subject=Line%20cook%20at%20Bar%20Ama")
  })
})

describe("the row a list opens", () => {
  function List({ ids, open, listKey }: { ids: string[]; open?: string; listKey: string }) {
    useOpenFirstRow(ids, open, listKey)
    return null
  }

  it("is the one a link named, though it is past the first page of the tab it moved to", async () => {
    await draw(<List ids={["a", "b"]} open="a" listKey="active" />)
    await draw(<List ids={["c", "d"]} open="z" listKey="waiting" />)
    expect(went.search).not.toHaveBeenCalled()
  })

  it("is the first when only the tab changed", async () => {
    await draw(<List ids={["a", "b"]} open="a" listKey="active" />)
    await draw(<List ids={["c", "d"]} open="a" listKey="waiting" />)
    expect(went.search).toHaveBeenCalledWith({ open: "c" })
  })
})

const box = (id: string) => document.getElementById(id) as HTMLInputElement
const problem = (id: string) => (box(id).getAttribute("aria-invalid") === "true" ? document.getElementById(`${id}-problem`)?.textContent : null)
const type = (id: string, value: string) =>
  act(async () => {
    box(id).focus()
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(box(id), value)
    box(id).dispatchEvent(new Event("input", { bubbles: true }))
  })

describe("a shared saved list (task polish/38, Parts 17 and 20)", () => {
  const list = {
    id: "l1", name: "Date night", isPublic: true, siteId: "s1", siteName: "Alpha", siteUrl: "http://site.test",
    profileUrl: "http://site.test/@sam", items: [], properties: [], people: [], places: [],
  } as SavedCollection

  it("says Copied once its link is on the clipboard", async () => {
    const write = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText: write } })
    await draw(<SavedListings initial={[list]} mail={[]} directoryOn />)
    await click("Copy link")
    expect(write).toHaveBeenCalledWith("http://site.test/@sam")
    expect(text()).toContain("Copied")
    vi.unstubAllGlobals()
  })

  it("asks for a name under the box when it is renamed to nothing", async () => {
    await draw(<SavedListings initial={[list]} mail={[]} directoryOn />)
    await click("Edit Date night")
    await type("saved-list-name", " ")
    await click("Save changes")
    expect(problem("saved-list-name")).toBe("Give it a name.")
    expect(document.activeElement).toBe(box("saved-list-name"))
    expect(doors.renameMySavedList).not.toHaveBeenCalled()
  })
})

it("Settings, Directory says what is wrong under each box (task polish/38, Part 19)", async () => {
  window.localStorage.clear()
  // Every time zone there is would be drawn again with each letter typed.
  const zones = vi.spyOn(Intl, "supportedValuesOf").mockReturnValue(["America/Toronto"])
  doors.loadCategories.mockResolvedValue([])
  doors.loadDirectorySettings.mockResolvedValue({
    browseTitle: "Places", browseIntro: "", pageSize: 24, defaultSort: "featured", browseCategoriesEnabled: false,
    browseCategorySource: "top", browsePickedCategoryIds: [], neighbourhoodCategoryId: "", timeZone: "America/Toronto",
    geocodingKeyStatus: null, mapKeyStatus: null,
  })
  doors.saveBrowseSettings.mockResolvedValue({})
  await draw(<DirectorySettings />)
  if (!box("directory-browse-title")) await act(async () => [...document.querySelectorAll("button")].find((each) => each.textContent?.includes("Directory page"))!.click())
  await type("directory-browse-title", "")
  expect(problem("directory-browse-title")).toBeNull()
  await act(async () => box("directory-browse-title").blur())
  expect(problem("directory-browse-title")).toBe("Give the page a title.")
  await type("directory-page-size", "5")
  await act(async () => box("directory-page-size").blur())
  expect(problem("directory-page-size")).toBe("It has to be a whole number from 6 to 48.")
  expect(doors.saveBrowseSettings).not.toHaveBeenCalled()
  await type("directory-browse-title", "Every place")
  expect(problem("directory-browse-title")).toBeNull()
  await act(async () => box("directory-browse-title").blur())
  expect(doors.saveBrowseSettings).toHaveBeenCalledWith(expect.objectContaining({ browseTitle: "Every place", pageSize: 24 }))
  expect(text()).toContain("11/120")
  zones.mockRestore()
})
