import { readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

/**
 * The video part is an admin's (Tyler, 30 Nov 2026: "do 2", of making it
 * admin-only). Sign-up is open and the AI keys are the whole app's, so a
 * server function here that let any signed-in account in would let a stranger
 * who registered spend them. This reads every server function in this folder
 * and insists on a door that refuses such an account:
 *
 * - `adminGet` / `adminPost`: a signed-in admin.
 * - `editorGet` / `editorPost`: a signed-in admin, or a guest sent from
 *   Project for that one project (`src/server/video/project-guests.ts`).
 * - `phoneOpen` / `phoneGet` / `phonePost`: a phone holding a link an admin
 *   made (`workspace/docs/phone-uploads.md`).
 */

const DIR = join(process.cwd(), "src/lib/api/video")
/** Open on purpose, with why. The same entry is in `src/app/open-endpoints.ts`. */
const OPEN_ON_PURPOSE = new Set([
  // A share link is opened by people with no account; its token is the check.
  "export-shares.ts:readSharedExportFn",
])

const DOORS = ["adminGet", "adminPost", "editorGet", "editorPost", "phoneOpen", "phoneGet", "phonePost"]

function serverFns() {
  return readdirSync(DIR)
    .filter((file) => file.endsWith(".ts") && !file.endsWith(".test.ts"))
    .flatMap((file) => {
      const source = readFileSync(join(DIR, file), "utf8")
      const starts = [...source.matchAll(/const (\w+) = createServerFn\(/g)]
      return starts.map((match, index) => ({
        name: `${file}:${match[1]}`,
        body: source.slice(match.index, starts[index + 1]?.index ?? source.length),
      }))
    })
}

describe("the video part's server functions", () => {
  it("finds them", () => {
    expect(serverFns().length).toBeGreaterThan(200)
  })

  it("never let in an account that is only signed in", () => {
    const open = serverFns()
      .filter(({ name }) => !OPEN_ON_PURPOSE.has(name))
      .filter(({ body }) => /\buser(Get|Post)\b/.test(body) || !DOORS.some((door) => new RegExp(`\\.middleware\\(\\[[^\\]]*\\b${door}\\b`).test(body)))
      .map(({ name }) => name)
    expect(open).toEqual([])
  })
})
