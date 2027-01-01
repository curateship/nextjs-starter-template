import { readFile } from "node:fs/promises"

import type { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { customShellWorkspaces } from "@/server/schema"
import { createTestDatabase, insertWorkspace, type TestDatabase } from "@/server/test-support"

/**
 * Migration 0268, the Copy trade link, on menus shaped like saved ones. The
 * test database has already run it once on no data, so each test writes a menu
 * and runs the file again.
 */

let client: PGlite
let database: TestDatabase

beforeEach(async () => {
  ;({ client, db: database } = await createTestDatabase())
})

afterEach(async () => {
  await client.close()
})

const run = async () =>
  client.exec(await readFile(new URL("../../../../drizzle/0268_trade_copy_trade_menu_link.sql", import.meta.url), "utf8"))

type Entry = { id: string; href: string; label: string; roles?: string[]; children?: Entry[] }

const item = (href: string, label: string, children?: unknown[]) => ({
  id: `item-${label}`,
  type: "item",
  icon: "workflow",
  href,
  label,
  visible: true,
  ...(children ? { children } : {}),
})
const child = (href: string, label: string) => ({ id: `child-${label}`, href, label, visible: true })
const menu = (...entries: unknown[]) => [{ id: "section", title: "Navigation", entries }]

async function entriesAfter(sections: unknown[], times = 1): Promise<Entry[]> {
  const site = await insertWorkspace(database, { settings: { sections } })
  for (let nth = 0; nth < times; nth += 1) await run()
  const [row] = await database
    .select({ settings: customShellWorkspaces.settings })
    .from(customShellWorkspaces)
    .where(eq(customShellWorkspaces.id, site.id))
  return (row.settings as { sections: { entries: Entry[] }[] }).sections[0].entries
}

const hrefs = (entries: Entry[]) => entries.map((entry) => entry.href)

describe("the Copy trade link", () => {
  it("goes right after a Bots link, for admins", async () => {
    const entries = await entriesAfter(menu(item("/trade", "Trade"), item("/bots", "Bots"), item("/admin/crm", "CRM")))
    expect(hrefs(entries)).toEqual(["/trade", "/bots", "/copy-trade", "/admin/crm"])
    expect(entries[2]).toMatchObject({ label: "Copy trade", roles: ["admin"] })
  })

  it("goes under the same entry when Bots is nested", async () => {
    const entries = await entriesAfter(
      menu(item("/trade", "Trade", [child("/bots", "Bots"), child("/x", "X")]), item("/admin/dashboard", "Admin"))
    )
    expect(hrefs(entries)).toEqual(["/trade", "/admin/dashboard"])
    expect(hrefs(entries[0].children ?? [])).toEqual(["/bots", "/copy-trade", "/x"])
  })

  it("goes after Trade when there is no Bots link", async () => {
    expect(hrefs(await entriesAfter(menu(item("/trade", "Trade"), item("/x", "X"))))).toEqual(["/trade", "/copy-trade", "/x"])
  })

  it("is added once, and never to a menu with neither link", async () => {
    expect(hrefs(await entriesAfter(menu(item("/bots", "Bots")), 2))).toEqual(["/bots", "/copy-trade"])
    expect(hrefs(await entriesAfter(menu(item("/x", "X"))))).toEqual(["/x"])
  })

  it("leaves a page whose address only starts the same alone", async () => {
    expect(hrefs(await entriesAfter(menu(item("/bots-old", "Old"))))).toEqual(["/bots-old"])
  })
})
