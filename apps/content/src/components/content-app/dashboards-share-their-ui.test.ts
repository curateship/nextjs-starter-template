import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { expect, it } from "vitest"

/**
 * Content's dashboards draw their lists, records, ⋮, footers, forms and
 * questions from the shell's shared pieces, so one change reaches all of them
 * (Tyler, 31 Dec 2026: "so one change for one changes for all"). This fails
 * when a dashboard file draws its own, and names the file. What each piece is
 * for: the repo's `docs/shell/three-panel-pieces.md`.
 *
 * `except` holds the files that keep their own on purpose, each with its
 * reason. A file that no longer needs it fails the second test until it is taken out.
 */

const COMPONENTS = join(import.meta.dirname, "..")
/** Every folder a dashboard is drawn from. The three editors keep their own windows (Tyler's D8 answer covers the dashboards). */
const FOLDERS = ["anti-detect", "archive", "browser", "content-app", "phones", "social", "video-assets", "video-flow", "viral"]

const files = FOLDERS.flatMap((folder) =>
  readdirSync(join(COMPONENTS, folder), { recursive: true, encoding: "utf8" })
    .filter((path) => path.endsWith(".tsx") && !path.includes(".test."))
    .map((path) => ({ path: `${folder}/${path}`, code: readFileSync(join(COMPONENTS, folder, path), "utf8") }))
)

const RULES: { name: string; draws: RegExp; instead: string; except: string[] }[] = [
  {
    name: "tables",
    draws: /<CrmTable\b|<CrmListHeader\b|<ListHeader\b|<CrmRowMenu\b|<SelectedMenu\b/,
    instead: "RecordsList or PageList for the table, its header and its ⋮",
    except: [
      // A mailbox's mail, grouped by sender inside Emails, with a height and folds of its own.
      "anti-detect/mailbox-inbox.tsx",
      // The header itself, for a middle that is not a list (`PlainMiddle`).
      "content-app/list-header.tsx",
      // Jobs: a table inside a dropdown, with no record to open.
      "social/jobs/jobs-dashboard.tsx",
      // The video and carousel editors' own list.
      "video-assets/pieces-panel.tsx",
    ],
  },
  {
    name: "dots",
    draws: /EllipsisVertical|MoreVertical|MoreHorizontal|<RecordMenu\b/,
    instead: "RecordFooter or RecordsList, which draw the ⋮",
    except: ["video-assets/pieces-panel.tsx"],
  },
  {
    name: "windows",
    draws: /ui\/dialog"|confirm-dialog"|modal-shell"|form-dialog"/,
    instead: "a dropdown: QuestionDropdown, FormDropdown or ActionQuestion",
    except: [
      // Three that show something large, not a form: a playing video, a phone's live screen, a full-size file.
      "content-app/channel-tracker/video-player.tsx",
      "phones/phone-screen-dialog.tsx",
      "video-flow/flow-media-viewer.tsx",
      // The editors keep their own windows.
      "video-assets/pieces-panel.tsx",
    ],
  },
  {
    name: "records",
    draws: /<InspectorHeader\b|<InspectorCard\b|<PanelHeader\b/,
    instead: "RecordFrame with RecordDetails and RecordGroup",
    // A draft's cards are drawn in the editors too, whose panel is narrower.
    except: ["content-app/draft-details/draft-card.tsx"],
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

/** Records with nothing to do to them, and so no footer. */
const NO_FOOTER: string[] = [
  // The frame itself: each draft's panel hands it a footer.
  "content-app/draft-details/draft-frame.tsx",
  // The project's accounts on a network, to read. An account opens on the Accounts dashboard.
  "social/promote-accounts-panel.tsx",
  // A node, a run's step and its last step, whose own buttons are in the panel (`workspace/docs/flow.md`).
  "video-flow/flow-node-panel.tsx",
  "video-flow/run-save-step.tsx",
  "video-flow/run-step-panel.tsx",
]

it("gives every open record the shared footer", () => {
  const without = files.filter(({ code }) => code.includes("<RecordFrame") && !code.includes("<RecordFooter")).map(({ path }) => path)
  expect(without.sort()).toEqual([...NO_FOOTER].sort())
})
