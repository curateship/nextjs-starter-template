import { readdirSync, readFileSync } from "node:fs"
import { basename, join } from "node:path"
import { expect, it } from "vitest"

/**
 * Project draws its left panels, tables, ⋮, footers and questions from the
 * shell's shared pieces, so one change reaches every app (Tyler, 31 Dec 2026:
 * "so one change for one changes for all"). This fails when a file draws its
 * own, and names the file. Copied from Directory's.
 */

const files = readdirSync(import.meta.dirname, { recursive: true, encoding: "utf8" })
  .filter((path) => path.endsWith(".tsx") && !path.includes(".test."))
  .map((path) => ({ path, code: readFileSync(join(import.meta.dirname, path), "utf8") }))

/** Project's own frame holds the address, the remembered task and phone swipes the shell's `ThreePanelDashboard` has no place for. */
const OWN_FRAME = ["my-dashboard.tsx", "admin-dashboard.tsx", "project-workspace.tsx", "team-dashboard.tsx"]

const RULES: { draws: RegExp; instead: string; except?: string[] }[] = [
  { draws: /<ThreePanels\b|<CrmPagePanel\b/, instead: "Project's four dashboards for the frame", except: OWN_FRAME },
  {
    draws: /<CrmTable\b|<CrmListHeader\b|<CrmRowMenu\b|<SelectedMenu\b/,
    instead: "RecordsList for the table, its header and its ⋮",
    except: [
      // A task drags between headings and stands under several, which RecordsList doesn't do.
      "task-list.tsx",
      "task-row-menu.tsx",
      "selected-tasks-menu.tsx",
      // A file opens its task, so it has no record of its own, and its header is the project's tabs.
      "project-files.tsx",
      // A right-click on empty space, where there is no row.
      "blank-space-menu.tsx",
    ],
  },
  {
    draws: /EllipsisVertical|MoreVertical|MoreHorizontal/,
    instead: "RecordFooter, RecordsList or TabbedMenu, which draw the ⋮",
    except: [
      // A message, an announcement, a habit and a Board card each have a ⋮ of their own, and none is an open record.
      "task-chat.tsx",
      "team-announcement.tsx",
      "daily-settings.tsx",
      "task-board.tsx",
    ],
  },
  { draws: /ui\/dialog"|form-dialog"/, instead: "a dropdown: FormDropdown, ViewDropdown or DropdownView" },
]

it("finds every dashboard", () => {
  expect(files.filter(({ code }) => code.includes("<ThreePanels")).map(({ path }) => path).sort()).toEqual([...OWN_FRAME].sort())
})

it.each(RULES)("use $instead", ({ draws, except = [] }) => {
  expect(files.filter(({ path, code }) => draws.test(code) && !except.includes(basename(path))).map(({ path }) => path)).toEqual([])
})

// The "are you sure?" windows stay (Shell look, part 10), and ask only that.
it("opens a window only to ask whether you are sure", () => {
  const windows = files.filter(({ code }) => code.includes('ui/confirm-dialog"')).map(({ path }) => path)
  expect(windows.filter((path) => !files.find((file) => file.path === path)!.code.includes("<ConfirmDialog"))).toEqual([])
})

it("gives every open record the shared footer", () => {
  expect(files.filter(({ code }) => code.includes("<RecordFrame") && !code.includes("<RecordFooter")).map(({ path }) => path)).toEqual([])
})
