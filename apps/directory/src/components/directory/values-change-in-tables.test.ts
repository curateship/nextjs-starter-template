import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

/**
 * "All tables col value should be editable" (Tyler, 1 Jan 2027): a value the
 * open record's Details can change is changed in its column too. This is the
 * list of them, read against the columns as they are written, so one that goes
 * back to plain words fails here. A column that isn't on it must be a fact
 * nobody can change: say which in the list below.
 */
const LISTS: Record<string, { changes: string[]; facts: string[] }> = {
  "directory/listings-dashboard/sections/listings-section.tsx": { changes: ["type", "categories"], facts: ["views", "updated", "created"] },
  "directory/listings-dashboard/sections/promotions-section.tsx": { changes: ["status", "start"], facts: ["views", "updated"] },
  "directory/listings-dashboard/sections/votes-section.tsx": { changes: ["status", "opens", "closes"], facts: ["questions", "updated"] },
  "directory/listings-dashboard/sections/categories-section.tsx": { changes: ["slug"], facts: ["listings"] },
  "directory/listings-dashboard/sections/saved-section.tsx": { changes: ["visibility"], facts: ["owner", "listings"] },
  "directory/listings-dashboard/sections/fields-section.tsx": { changes: ["layout"], facts: ["fields", "used"] },
  "directory/types/site-types-section.tsx": { changes: ["color", "cards"], facts: ["count"] },
  "directory/visitors-section.tsx": { changes: ["stage"], facts: [] },
  "events/events-dashboard/sections/events-section.tsx": { changes: ["date", "festival", "categories", "visibility"], facts: ["views", "updated"] },
  "events/events-dashboard/sections/festivals-section.tsx": { changes: ["status"], facts: ["dates", "events"] },
  "jobs/jobs-dashboard/sections/jobs-section.tsx": { changes: ["kind", "pay", "date"], facts: ["applications", "views"] },
  "posts/posts-dashboard/sections/posts-section.tsx": { changes: ["status", "missing", "kind", "published", "categories"], facts: ["views", "updated"] },
  // "why" is what the admin said when it was refused.
  "real-estate/real-estate-dashboard/sections/real-estate-list-section.tsx": { changes: ["price", "kind", "date"], facts: ["why", "views"] },
  "directory-people/people-dashboard/sections/people-section.tsx": { changes: ["role", "place"], facts: ["views", "changed"] },
  "city-tracker/tracker-dashboard/sections/places-section.tsx": { changes: ["status", "kind", "neighbourhood"], facts: ["views", "changed"] },
  "newsletters/dashboard/sections/subscribers-section.tsx": { changes: ["name", "status", "tags"], facts: ["from", "joined"] },
}

/** Each column of the list's table, by its key, as it is written. */
function columnsOf(file: string): Map<string, string> {
  const source = readFileSync(join(process.cwd(), "src/components", file), "utf8")
  const starts = [...source.matchAll(/^( *)(?:\{|.*[[(?:] ?\{) ?(?:\n\1 {2})?key: "(\w+)"[^,\n]*,\s*label: /gm)]
  return new Map(
    starts.map((found, index) => [found[2], source.slice(found.index, starts[index + 1]?.index ?? source.length).split(/\n *\](?:\}|,|$)/m)[0]] as const).filter(([, words]) => /\bwidth: /.test(words.slice(0, 260)))
  )
}

describe("values in the dashboards' tables", () => {
  it.each(Object.entries(LISTS))("%s", (file, { changes, facts }) => {
    const columns = columnsOf(file)
    expect([...columns.keys()].sort()).toEqual([...changes, ...facts].sort())
    const changeable = [...columns].filter(([, words]) => /\bchange: |<(?!None|Missing|Link|Property)\w*Cell\b/.test(words)).map(([key]) => key)
    expect(changeable.sort()).toEqual([...changes].sort())
  })
})
