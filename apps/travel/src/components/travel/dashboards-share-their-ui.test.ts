import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { expect, it } from "vitest"

/**
 * Travel draws its left panel, tables, ⋮, footers and questions from the
 * shell's shared pieces, so one change reaches every app (Tyler, 31 Dec 2026:
 * "so one change for one changes for all"). This fails when a file draws its
 * own, and names the file. Copied from Directory's.
 */

const files = readdirSync(import.meta.dirname, { encoding: "utf8" })
  .filter((path) => path.endsWith(".tsx") && !path.includes(".test.") && path !== "panel-test-support.tsx")
  .map((path) => ({ path, code: readFileSync(join(import.meta.dirname, path), "utf8") }))

/** The trip page keeps its own frame: the Board and its tabs in the middle, and a day's ⋮ with views inside it. */
const TRIP_PAGE = ["trip-workspace.tsx", "schedule-panel.tsx", "schedule-menus.tsx", "day-menu.tsx", "trip-places-panel.tsx"]

const RULES: { draws: RegExp; instead: string; except?: string[] }[] = [
  { draws: /<ThreePanels\b|<CrmPagePanel\b/, instead: "ThreePanelDashboard for the frame and the left panel", except: TRIP_PAGE },
  { draws: /<CrmTable\b|<CrmListHeader\b|<SelectedMenu\b/, instead: "RecordsList for the table, its header and its ⋮", except: TRIP_PAGE },
  {
    draws: /EllipsisVertical|MoreVertical|MoreHorizontal/,
    instead: "RecordFooter, RecordsList or FoldingMenu, which draw the ⋮",
    // A tag's own ⋮, on its row in the Tags block.
    except: [...TRIP_PAGE, "trips-blocks.tsx"],
  },
  {
    draws: /ui\/dialog"|confirm-dialog"|form-dialog"/,
    instead: "a dropdown: QuestionDropdown, FormDropdown or ActionQuestion",
    // One picks a picture, as the shell's media picker does. The other shows one over the whole page.
    except: ["unsplash-picker.tsx", "activity-photos-row.tsx"],
  },
]

it("finds the dashboard's files", () => {
  expect(files.some(({ code }) => code.includes("<ThreePanelDashboard"))).toBe(true)
})

it.each(RULES)("use $instead", ({ draws, except = [] }) => {
  expect(files.filter(({ path, code }) => draws.test(code) && !except.includes(path)).map(({ path }) => path)).toEqual([])
})

it("gives every open record the shared footer", () => {
  expect(files.filter(({ code }) => code.includes("<RecordFrame") && !code.includes("<RecordFooter")).map(({ path }) => path)).toEqual([])
})
