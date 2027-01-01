import { readdirSync, readFileSync } from "node:fs"
import { basename, dirname, join, relative } from "node:path"
import { expect, it } from "vitest"

/**
 * The Dating dashboard draws its left panel, tables, ⋮, footers and questions
 * from the shell's shared pieces, so one change there reaches it too (Tyler,
 * 31 Dec 2026: "so one change for one changes for all"). This fails when one
 * of its files draws its own, and names the file. What each piece is for: the
 * repo's `docs/shell/three-panel-pieces.md`.
 */

const COMPONENTS = join(import.meta.dirname, "..")

const sources = readdirSync(COMPONENTS, { recursive: true, encoding: "utf8" })
  .filter((path) => path.endsWith(".tsx") && !path.includes(".test."))
  .map((path) => ({ path, code: readFileSync(join(COMPONENTS, path), "utf8") }))
/** Where the shell's own pieces are. They draw the frame, so they aren't checked against it. */
const own = sources.filter(({ path }) => !path.startsWith("shared/"))

const dashboards = own.filter(({ code }) => code.includes("<ThreePanelDashboard")).map(({ path }) => dirname(path))
const files = own.filter(({ path }) => dashboards.some((folder) => !relative(folder, path).startsWith("..")))

const RULES: { draws: RegExp; instead: string; except?: string[] }[] = [
  { draws: /<ThreePanels\b|<CrmPagePanel\b/, instead: "ThreePanelDashboard for the frame and the left panel" },
  { draws: /<CrmTable\b|<CrmListHeader\b|<CrmRowMenu\b|<SelectedMenu\b/, instead: "RecordsList for the table, its header and its ⋮" },
  { draws: /EllipsisVertical|MoreVertical|MoreHorizontal/, instead: "RecordFooter or RecordsList, which draw the ⋮" },
  {
    draws: /ui\/dialog"|confirm-dialog"/,
    instead: "a dropdown: QuestionDropdown, FormDropdown or ActionQuestion",
    // A photo at full size, and the phone's own screen: pictures to look at, with nothing to ask or fill in.
    except: ["picture-dialog.tsx", "screen-window.tsx"],
  },
]

it("finds the dashboard", () => {
  expect(dashboards.length).toBeGreaterThanOrEqual(1)
})

it.each(RULES)("use $instead", ({ draws, except = [] }) => {
  expect(files.filter(({ path, code }) => draws.test(code) && !except.includes(basename(path))).map(({ path }) => path)).toEqual([])
})

it("gives every open record the shared footer", () => {
  expect(files.filter(({ code }) => code.includes("<RecordFrame") && !code.includes("<RecordFooter")).map(({ path }) => path)).toEqual([])
})
