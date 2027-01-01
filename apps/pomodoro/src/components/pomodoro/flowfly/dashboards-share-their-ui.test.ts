import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { expect, it } from "vitest"

/**
 * Flowfly draws its frame, lists, records, ⋮, footers, forms and questions
 * from the shell's shared pieces, so one change reaches every dashboard
 * (Tyler, 31 Dec 2026: "We need all 3 panels dashboard to share the Ui so one
 * change for one changes for all"). This fails when a Flowfly file draws its
 * own, and names the file. What each piece is for: the repo's
 * `docs/shell/three-panel-pieces.md`.
 *
 * `except` holds the files that keep their own on purpose, each with its
 * reason. A file that no longer needs it fails the second test until it is
 * taken out.
 */

const FOLDER = join(import.meta.dirname, "..")

/** Everything in `flowfly/`, and each admin list beside it. */
const files = readdirSync(FOLDER, { recursive: true, encoding: "utf8" })
  .filter((path) => path.endsWith(".tsx") && !path.includes(".test.") && (path.startsWith("flowfly/") || path.startsWith("admin-")))
  .map((path) => ({ path, code: readFileSync(join(FOLDER, path), "utf8") }))

const RULES: { name: string; draws: RegExp; instead: string; except: string[] }[] = [
  {
    name: "tables",
    draws: /<Table\b|<table\b|<CrmTable\b|<CrmListHeader\b|<ListHeader\b|<CrmRowMenu\b|<SelectedMenu\b/,
    instead: "FlowflyList, which is RecordsList with the list's address",
    except: [],
  },
  {
    name: "dots",
    draws: /EllipsisVertical|MoreVertical|MoreHorizontal|<RecordMenu\b/,
    instead: "RecordFooter or RecordsList, which draw the ⋮",
    // One line of a room's chat, inside a card, with actions of its own.
    except: ["flowfly/line-menu.tsx"],
  },
  {
    name: "windows",
    draws: /ui\/dialog"|confirm-dialog"|modal-shell"|form-dialog"|ui\/sheet"/,
    instead: "a dropdown: QuestionDropdown, FormDropdown or a record action's view",
    except: [],
  },
  {
    name: "records",
    draws: /<InspectorHeader\b|<InspectorCard\b|<PanelHeader\b|<RecordFrame\b/,
    instead: "FlowflyRecord",
    except: [
      // FlowflyRecord itself.
      "flowfly/flowfly-record.tsx",
      // The member, with a photo, four cards and tabs in them.
      "admin-member-record.tsx",
    ],
  },
  {
    name: "frames",
    draws: /<ThreePanels\b|<DashboardPagePanel\b|<ResizablePanel/,
    instead: "ThreePanelDashboard",
    except: [],
  },
]

it.each(RULES)("$name: use $instead", ({ draws, except }) => {
  const allowed = new Set(except)
  expect(files.filter(({ path, code }) => draws.test(code) && !allowed.has(path)).map(({ path }) => path)).toEqual([])
})

it.each(RULES)("$name: allows no file that no longer needs it", ({ draws, except }) => {
  const drawing = new Set(files.filter(({ code }) => draws.test(code)).map(({ path }) => path))
  expect(except.filter((path) => !drawing.has(path))).toEqual([])
})

it("gives every open record the shared footer", () => {
  expect(files.filter(({ code }) => code.includes("<RecordFrame") && !code.includes("<RecordFooter")).map(({ path }) => path)).toEqual([])
})
