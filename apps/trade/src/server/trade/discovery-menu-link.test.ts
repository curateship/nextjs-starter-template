import { readFile } from "node:fs/promises"

import type { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, expect, it } from "vitest"

import { customShellWorkspaces } from "@/server/schema"
import {
  createTestDatabase,
  insertWorkspace,
  type TestDatabase,
} from "@/server/test-support"

/**
 * Migration 0262, which takes Discovery's link out of saved menus. The test
 * database has already run it once on no data, so each test writes a menu and
 * runs the file again.
 */

let client: PGlite
let database: TestDatabase

beforeEach(async () => {
  ;({ client, db: database } = await createTestDatabase())
})
afterEach(async () => {
  await client.close()
})

async function runMigration() {
  await client.exec(
    await readFile(
      new URL(
        "../../../drizzle/0262_trade_menu_drop_discovery_link.sql",
        import.meta.url
      ),
      "utf8"
    )
  )
}

const item = (href: string, label: string, children?: unknown[]) => ({
  id: href,
  href,
  label,
  type: "item",
  visible: true,
  ...(children ? { children } : {}),
})

async function menuAfter(entries: unknown[]) {
  const sections = [{ id: "s", title: "Navigation", entries }]
  const site = await insertWorkspace(database, { settings: { sections } })
  await runMigration()
  const [row] = await database
    .select({ settings: customShellWorkspaces.settings })
    .from(customShellWorkspaces)
    .where(eq(customShellWorkspaces.id, site.id))
  return (row.settings as { sections: { entries: unknown[] }[] }).sections[0]
    .entries
}

it("takes the link out from under Trade and leaves Bots there", async () => {
  // The shape Nodabot's menu had on 30 Dec 2026.
  expect(
    await menuAfter([
      item("/trade", "Trade", [
        item("/bots", "Bots"),
        item("/admin/markets", "Discovery"),
      ]),
      item("/admin/crm", "CRM"),
    ])
  ).toEqual([
    item("/trade", "Trade", [item("/bots", "Bots")]),
    item("/admin/crm", "CRM"),
  ])
})

it("moves what was nested under a removed link up into its place", async () => {
  expect(
    await menuAfter([
      item("/trade", "Trade"),
      item("/Admin/Markets?view=all", "Discovery", [
        item("/admin/pages", "Pages"),
        item("/bots", "Bots"),
      ]),
      item("/admin/crm", "CRM"),
    ])
  ).toEqual([
    item("/trade", "Trade"),
    item("/admin/pages", "Pages"),
    item("/bots", "Bots"),
    item("/admin/crm", "CRM"),
  ])
})

it("leaves every other link alone, one with a longer name included", async () => {
  const entries = [
    item("/trade", "Trade", []),
    item("/admin/marketsmith", "Not ours"),
    item("/admin/settings?tab=markets", "Markets settings"),
  ]
  expect(await menuAfter(entries)).toEqual(entries)
})
