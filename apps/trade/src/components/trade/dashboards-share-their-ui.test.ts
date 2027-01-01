import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { expect, it } from "vitest"

/**
 * Bots and Copy trade draw their left panel, lists, ⋮ and footers from the
 * shell's shared pieces, and Trade's open trade does too, so a change to the
 * design reaches them on the next shell merge. This fails when a file draws
 * its own, and names the file. Trade's own middle and left panels hold a chart
 * and live blocks, which the shell has no piece for.
 */

const COMPONENTS = join(import.meta.dirname, "..")
const files = readdirSync(COMPONENTS, { recursive: true, encoding: "utf8" })
  .filter((path) => path.endsWith(".tsx") && !path.includes(".test."))
  .map((path) => ({ path, code: readFileSync(join(COMPONENTS, path), "utf8") }))
const inFolders = (...folders: string[]) =>
  files.filter(({ path }) => folders.some((folder) => path.startsWith(`${folder}/`)))
const named = (found: typeof files) => found.map(({ path }) => path)

const LISTS = inFolders("bots", "copy-trade")
const TRADES_OWN = inFolders("trade", "bots", "copy-trade", "flow-run", "backtest", "recipes", "pnl", "workers")

it("finds the files it checks", () => {
  expect(LISTS.length).toBeGreaterThan(20)
  expect(TRADES_OWN.length).toBeGreaterThan(150)
})

it("draws Bots and Copy trade in the shared three panels", () => {
  for (const path of ["bots/bots-dashboard.tsx", "copy-trade/copy-trade-dashboard.tsx"]) {
    expect(files.find((file) => file.path === path)?.code).toContain("<ThreePanels")
  }
})

it("draws no ⋮ or window of its own in Bots and Copy trade", () => {
  expect(named(LISTS.filter(({ code }) => /EllipsisVertical|MoreVertical|MoreHorizontal/.test(code)))).toEqual([])
  expect(named(LISTS.filter(({ code }) => /ui\/dialog"|confirm-dialog"/.test(code)))).toEqual([])
})

it("gives every open record the shared footer", () => {
  expect(named(TRADES_OWN.filter(({ code }) => code.includes("<RecordFrame") && !code.includes("<RecordFooter")))).toEqual([])
})

it("uses the app's tooltips, never the browser's", () => {
  const own = /<(?:button|span|div|a|p|li|td|th|tr|svg|label|i|h[1-6]|Button|TableCell|TableRow|Badge)\b(?:[^<>]|=>|<(?=\s))*?\stitle=/
  expect(own.test('<span\n  className="x"\n  title={name}\n>')).toBe(true)
  expect(own.test('<Button onClick={() => shut()} title="Shut">')).toBe(true)
  expect(named(TRADES_OWN.filter(({ code }) => own.test(code)))).toEqual([])
})
