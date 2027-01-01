import { PGlite } from "@electric-sql/pglite"
import { afterEach, beforeEach, expect, it } from "vitest"

import { PROTOCOLS_BLOCK_NODE } from "@/lib/trade/trade-pages"
import { type CustomShellDb } from "@/server/db"
import { createTestDatabase, insertUser } from "@/server/test-support"
import { getBotsPage, setBotsPageLock } from "@/server/trade/bots-page"
import { getCopyTradePage } from "@/server/trade/copy-trade/page"
import { setCoverEverywhere } from "@/server/trade/dashboard-covers"
import { loadTradePage, saveTradePage } from "@/server/trade/pages"

let client: PGlite
let database: CustomShellDb

beforeEach(async () => {
  const testDb = await createTestDatabase()
  client = testDb.client
  database = testDb.db
})

afterEach(async () => {
  await client.close()
})

const cover = { coverUrl: "/media/hills.webp", coverImages: ["/media/hills.webp"] }

it("puts the cover on all three pages and nobody else's, never written ones included", async () => {
  const mine = await insertUser(database)
  const other = await insertUser(database)
  await setCoverEverywhere(mine.id, cover, database)
  expect(await loadTradePage(mine.id, database)).toMatchObject(cover)
  expect(await getBotsPage(mine.id, database)).toMatchObject(cover)
  expect(await getCopyTradePage(mine.id, database)).toMatchObject(cover)
  expect((await loadTradePage(other.id, database)).coverUrl).toBeNull()
  expect((await getBotsPage(other.id, database)).coverUrl).toBeNull()
})

it("leaves what is written and the locks as they are", async () => {
  const { id } = await insertUser(database)
  const words = { type: "paragraph", content: [{ type: "text", text: "Watch the funding." }] }
  const body = JSON.stringify({ type: "doc", content: [{ type: PROTOCOLS_BLOCK_NODE }, words] })
  await saveTradePage(id, body, database)
  await setBotsPageLock(id, true, database)
  await setCoverEverywhere(id, cover, database)
  expect((await loadTradePage(id, database)).body).toBe(body)
  expect((await getBotsPage(id, database)).locked).toBe(true)
})
