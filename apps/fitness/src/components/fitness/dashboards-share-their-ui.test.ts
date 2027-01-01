import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { expect, it } from "vitest"

/**
 * Fitness's dashboards draw their panels, lists, ⋮, footers and questions from
 * the shell's shared pieces, as Directory's and Travel's do, so one change
 * reaches all of them (Tyler, 1 Jan 2027, Part 6). This fails when a file
 * draws its own, and names it. What each piece is for:
 * `docs/shell/three-panel-pieces.md`.
 *
 * `allowed` names the few files that may, and why.
 */
const sources = readdirSync(import.meta.dirname, { recursive: true, encoding: "utf8" })
  .filter((path) => path.endsWith(".tsx") && !path.includes(".test."))
  .map((path) => ({ path, code: readFileSync(join(import.meta.dirname, path), "utf8") }))

const RULES: { draws: RegExp; instead: string; allowed: string[] }[] = [
  {
    draws: /<ThreePanels\b|<CrmPagePanel\b/,
    instead: "ThreePanelDashboard for the frame and the left panel",
    // One program's middle is a board, as a trip's is in Travel.
    allowed: ["dashboard/program-dashboard.tsx"],
  },
  {
    draws: /<CrmTable\b|<CrmListHeader\b|<CrmRowMenu\b|<SelectedMenu\b/,
    instead: "RecordsList for the table, its header and its ⋮",
    // The program's own List, History, Progress and notes, which sit inside that middle. Each takes the shell's table or ⋮.
    allowed: [
      "actions-menu.tsx",
      "board/board-list.tsx",
      "board/board-tools.tsx",
      "picked-menu.tsx",
      "program/program-blocks.tsx",
      "progress/records-list.tsx",
    ],
  },
  { draws: /EllipsisVertical|MoreVertical|MoreHorizontal/, instead: "ActionsMenu, which draws every ⋮", allowed: ["actions-menu.tsx"] },
  {
    draws: /ui\/dialog"|ui\/sheet"|confirm-dialog"|big-window"/,
    instead: "a dropdown: QuestionDropdown, FormDropdown or ActionQuestion",
    // The two windows Tyler kept: a new program, and one photo large.
    allowed: ["photos/photo-viewer.tsx", "programs/new-program-dialog.tsx"],
  },
  { draws: /\buppercase\b/, instead: "headings as they are written, never in capitals", allowed: [] },
]

it.each(RULES)("use $instead", ({ draws, allowed }) => {
  expect(sources.filter(({ code }) => draws.test(code)).map(({ path }) => path).sort()).toEqual([...allowed].sort())
})

it("gives every open record the shared footer, but a check-in, which has nothing to do to it", () => {
  const without = sources.filter(({ code }) => code.includes("<RecordFrame") && !code.includes("<RecordFooter"))
  expect(without.map(({ path }) => path)).toEqual(["coaching/check-ins-section.tsx"])
})
