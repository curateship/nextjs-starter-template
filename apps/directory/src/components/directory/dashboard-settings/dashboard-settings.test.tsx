// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const doors = vi.hoisted(() => ({
  load: vi.fn(),
  claims: vi.fn(),
  browse: vi.fn(),
  messages: vi.fn(),
  zone: vi.fn(),
  words: vi.fn(),
  realEstate: vi.fn(),
  tracker: vi.fn(),
  newsletters: vi.fn(),
  toast: vi.fn(),
}))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: doors.toast, dismissErrorToast: vi.fn(), useErrorToast: vi.fn() }))
vi.mock("@/lib/api/directory/site-settings", () => ({
  loadSiteSettings: doors.load,
  savePublicPageWords: doors.words,
  loadMapKey: vi.fn(),
  removeGoogleKey: vi.fn(),
  testTownKey: vi.fn(),
}))
vi.mock("@/lib/api/directory/settings", () => ({
  saveBrowseSettings: doors.browse,
  saveOwnerMessagesEnabled: doors.messages,
  saveTimeZone: doors.zone,
  getDirectorySettingsErrorMessage: () => "Not saved.",
  getClearPublicPagesErrorMessage: () => "Not cleared.",
}))
vi.mock("@/lib/api/directory/geocoding-settings", () => ({ saveGeocodingKey: vi.fn(), saveMapDisplayKey: vi.fn() }))
vi.mock("@/lib/api/directory/claims", () => ({ saveClaimSettings: doors.claims, getClaimErrorMessage: () => "Not saved." }))
vi.mock("@/lib/api/content/pages", () => ({ savePageVisibility: vi.fn(), getPageVisibilityErrorMessage: () => "Not saved." }))
vi.mock("@/lib/api/real-estate/settings", () => ({ saveRealEstateSettingsPart: doors.realEstate }))
vi.mock("@/lib/api/city-tracker/settings", () => ({ saveTrackerSettingsPart: doors.tracker }))
vi.mock("@/lib/api/directory-people/settings", () => ({ savePeopleSettingsPart: vi.fn() }))
vi.mock("@/lib/api/newsletters/settings", () => ({ saveNewsletterSettingsPart: doors.newsletters }))

import type * as React from "react"

import { ListingsSettings, ListingsToggles } from "@/components/directory/dashboard-settings/listings-settings"
import { SiteSettingsProvider } from "@/components/directory/dashboard-settings/site-settings"
import { RealEstateToggles, TrackerToggles } from "@/components/directory/dashboard-settings/small-settings"
import { TabbedMenu } from "@/components/shared/notes/tabbed-menu"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { SiteSettings } from "@/lib/api/directory/site-settings"
import { TRACKER_SETTING_DEFAULTS } from "@/lib/city-tracker/tracker-settings"
import { PEOPLE_SETTING_DEFAULTS } from "@/lib/directory-people/people-settings"
import { cleanPageWords, DASHBOARD_PAGES } from "@/lib/directory/page-words"
import { STARTING_CLAIM_WORDS } from "@/lib/directory/setting-words"
import { NEWSLETTER_DEFAULTS } from "@/lib/newsletters/settings"
import { REAL_ESTATE_SETTING_DEFAULTS } from "@/lib/real-estate/real-estate-settings"

/** The settings in the dashboards' left ⋮ (task polish/41, Ask 2). */

const SETTINGS = {
  directory: {
    claimsEnabled: true,
    ...STARTING_CLAIM_WORDS,
    pageSize: 24,
    defaultSort: "order",
    browseTitle: "Directory",
    browseIntro: "",
    featuredFirst: true,
    mapEnabled: true,
    browseCategoriesEnabled: false,
    browseCategorySource: "top-level",
    browsePickedCategoryIds: [],
    neighbourhoodCategoryId: "",
    ownerMessagesEnabled: false,
    badgesEnabled: false,
    timeZone: "America/Toronto",
    jobPayRequired: true,
  },
  keys: { map: null, town: "••••1234", townOwn: true, townServer: false },
  posts: {},
  realEstate: REAL_ESTATE_SETTING_DEFAULTS,
  people: PEOPLE_SETTING_DEFAULTS,
  tracker: TRACKER_SETTING_DEFAULTS,
  newsletters: NEWSLETTER_DEFAULTS,
  words: cleanPageWords({}),
  pages: Object.fromEntries(DASHBOARD_PAGES.map((path) => [path, "everyone"])),
  about: { siteName: "Eat Drink", categories: [], types: [], paymentsReady: true, aiKeys: [], spentCents: 0, builtLine: "", canSend: true },
} as unknown as SiteSettings

let host: HTMLDivElement
let root: Root
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
  Element.prototype.scrollIntoView = () => undefined
  window.localStorage.clear()
  doors.load.mockResolvedValue(SETTINGS)
  host = document.body.appendChild(document.createElement("div"))
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  document.body.innerHTML = ""
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.resetAllMocks()
})

const draw = (content: React.ReactNode) =>
  act(async () =>
    root.render(
      <TooltipProvider>
        <SiteSettingsProvider>
          <TabbedMenu flat open onOpenChange={() => undefined} label="Settings" tabs={[{ value: "settings", label: "Settings", content }]} />
        </SiteSettingsProvider>
      </TooltipProvider>
    )
  )
const row = (id: string) => document.querySelector<HTMLElement>(`[data-menu-row="${id}"]`)!
const box = (id: string) => document.getElementById(id) as HTMLInputElement
const problem = (id: string) => document.getElementById(`${id}-problem`)?.textContent ?? null
const click = (target: HTMLElement) => act(async () => target.click())
const button = (words: string) => [...document.querySelectorAll("button")].find((each) => each.textContent?.trim() === words)!
const type = (id: string, value: string) =>
  act(async () => {
    const proto = box(id) instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(box(id), value)
    box(id).dispatchEvent(new Event("input", { bubbles: true }))
  })
const leave = (id: string) =>
  act(async () => {
    box(id).focus()
    box(id).blur()
  })

describe("the one read", () => {
  it("says so when it fails, never shows a setting as off, and reads again", async () => {
    window.sessionStorage.clear()
    doors.load.mockRejectedValueOnce(new Error("down"))
    await draw(<><ListingsSettings /><ListingsToggles /></>)
    // What an earlier read kept may stand under it, but never an answer nobody gave.
    expect(document.body.textContent).toContain("The settings could not be read.")
    await click(button("Try again"))
    expect(doors.load).toHaveBeenCalledTimes(2)
    expect(row("claims").textContent).toBe("ClaimsOn")
  })
})

describe("Listings", () => {
  it("opens every field of Claims, and leaving sends what the wait had not yet", async () => {
    doors.claims.mockResolvedValue(undefined)
    await draw(<ListingsSettings />)
    await click(row("claims"))
    for (const id of ["claims-enabled", "claimButtonLabel", "claimPendingMessage", "claimApprovedMessage"]) expect(box(id)).not.toBeNull()
    await click(box("claims-enabled"))
    await click(button("Claims"))
    expect(doors.claims).toHaveBeenCalledWith({ claimsEnabled: false, ...STARTING_CLAIM_WORDS })
    expect(row("claims").textContent).toBe("ClaimsOff")
  })

  it("a refused save says why, and the row still says what is saved", async () => {
    doors.claims.mockRejectedValue(new Error("no"))
    await draw(<ListingsSettings />)
    await click(row("claims"))
    await click(box("claims-enabled"))
    await click(button("Claims"))
    expect(doors.toast).toHaveBeenCalledWith("Not saved.")
    expect(row("claims").textContent).toBe("ClaimsOn")
  })

  it("flips an on or off setting on its row, and puts it back when refused", async () => {
    doors.messages.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("no"))
    await draw(<ListingsToggles />)
    await click(row("messages"))
    expect(doors.messages).toHaveBeenCalledWith(true)
    expect(row("messages").getAttribute("aria-checked")).toBe("true")
    await click(row("messages"))
    expect(row("messages").getAttribute("aria-checked")).toBe("true")
    expect(doors.toast).toHaveBeenCalledWith("Not saved.")
  })

  it("says what the map needs, and a wrong number of listings never holds the order back", async () => {
    doors.browse.mockResolvedValue(undefined)
    await draw(<ListingsToggles />)
    expect(row("map").textContent).toBe("MapNeeds a key")
    expect(row("town-search").textContent).toBe("Search by townOn")
    await click(row("order"))
    await type("directory-page-size", "5")
    expect(problem("directory-page-size")).toBeNull()
    await leave("directory-page-size")
    expect(problem("directory-page-size")).toBe("It has to be a whole number from 6 to 48.")
    await click(box("directory-featured-first"))
    await click(button("Listing order"))
    expect(doors.browse).toHaveBeenCalledWith({ pageSize: 24, defaultSort: "order", browseTitle: "Directory", browseIntro: "", featuredFirst: false })
  })

  it("asks before the time zone changes", async () => {
    doors.zone.mockResolvedValue(undefined)
    await draw(<ListingsSettings />)
    await act(async () => row("time-zone").dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0 })))
    await click(row("time-zone"))
    const vancouver = [...document.querySelectorAll<HTMLElement>("[role=option],[role=menuitemradio],button")].find((each) => each.textContent === "Vancouver, Pacific Time")!
    await click(vancouver)
    expect(doors.zone).not.toHaveBeenCalled()
    await click(button("Change the time zone"))
    expect(doors.zone).toHaveBeenCalledWith("America/Vancouver")
    expect(row("time-zone").textContent).toBe("Time zonePacific Time")
  })
})

describe("Property fees", () => {
  it("marks a box that can't be saved, and saves the others", async () => {
    doors.realEstate.mockResolvedValue(undefined)
    await draw(<RealEstateToggles />)
    await click(row("fees"))
    for (const [id, wrong, words] of [
      ["real-estate-sale", "ten", "It has to be a price of at least $0.50, such as 40 or 39.99."],
      ["real-estate-free", "1.5", "It has to be a whole number from 0 to"],
      ["real-estate-currency", "C", "It has to be three letters, such as CAD."],
    ] as const) {
      await type(id, wrong)
      expect(problem(id)).toBeNull()
      await leave(id)
      expect(problem(id)).toContain(words)
      expect(box(id).getAttribute("aria-invalid")).toBe("true")
    }
    // "$40" and "40" are the same price.
    await type("real-estate-rent", "$40")
    await click(button("Property fees"))
    expect(doors.realEstate).toHaveBeenCalledWith({ rentFeeCents: 4000 })
    expect(row("fees").textContent).toBe("Property feesno price and $40")
  })
})

describe("City tracker's introductions", () => {
  it("an emptied one shows its starting words again", async () => {
    doors.tracker.mockResolvedValue(undefined)
    await draw(<TrackerToggles />)
    expect(row("introductions").textContent).toBe("IntroductionsStarting words")
    await click(row("introductions"))
    await type("tracker-intro-soon", "On the way.")
    await type("tracker-intro-open", "")
    await click(button("Introductions"))
    expect(doors.tracker).toHaveBeenCalledWith({ intros: { ...TRACKER_SETTING_DEFAULTS.intros, soon: "On the way." } })
    expect(row("introductions").textContent).toBe("IntroductionsSet")
  })
})
