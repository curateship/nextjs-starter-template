import { readFile } from "node:fs/promises"

import type { PGlite } from "@electric-sql/pglite"
import { afterEach, beforeEach, expect, it } from "vitest"

import {
  createTestDatabase,
  insertUser,
  insertWorkspace,
  type TestDatabase,
} from "@/server/test-support"

/** Migration 0271, run over what an account from before it could have saved. */

let client: PGlite
let database: TestDatabase
let me: string

beforeEach(async () => {
  ;({ client, db: database } = await createTestDatabase())
  me = (await insertUser(database)).id
})
afterEach(async () => {
  await client.close()
})

const rows = async (query: string) => (await client.query(query)).rows

async function migrate() {
  const file = new URL("../../../../drizzle/0271_trade_remove_public_profiles.sql", import.meta.url)
  await client.exec(await readFile(file, "utf8"))
}

it("stops a copy of a member and leaves a copy of a Hyperliquid wallet running", async () => {
  await client.query(
    `INSERT INTO trade_wallets (user_id, id, label, kind, protocol, network, starting_balance)
     VALUES ($1, 'w', 'Practice', 'paper', 'hyperliquid', 'mainnet', 1000)`,
    [me]
  )
  await client.query(
    `INSERT INTO trade_copies (id, copier_user_id, copier_wallet_id, trader_user_id, trader_wallet_id, trader_address,
       protocol, dollars_per_trade, max_open_usd, max_leverage, price_allowance, status)
     VALUES ('member', $1, 'w', $1, 'theirs', NULL, 'hyperliquid', 200, 1000, 5, 0.01, 'paused'),
            ('wallet', $1, 'w', NULL, NULL, '0xabc', 'hyperliquid', 200, 1000, 5, 0.01, 'active')`,
    [me]
  )
  await client.exec(
    `INSERT INTO trade_copy_legs (copy_id, market_key, trader_sz) VALUES ('member', 'SOL', 1), ('wallet', 'SOL', 1)`
  )
  await migrate()
  expect(
    await rows(`SELECT id, status, stopped_at IS NOT NULL AS stopped FROM trade_copies ORDER BY id`)
  ).toEqual([
    { id: "member", status: "stopped", stopped: true },
    { id: "wallet", status: "active", stopped: false },
  ])
  expect(await rows(`SELECT copy_id FROM trade_copy_legs`)).toEqual([{ copy_id: "wallet" }])
})

it("takes the removed pages out of every saved menu and keeps the rest", async () => {
  const link = (href: string, children?: unknown[]) => ({ href, ...(children ? { children } : {}) })
  const saved = {
    sections: [
      {
        title: "Main",
        entries: [
          link("/trade", [link("/copy-trade?view=traders"), link("/Following")]),
          link("/traders", [link("/bots"), link("/admin/profiles")]),
          link("/admin/copy-trading?x=1"),
          link("/traders-club"),
        ],
      },
    ],
    publicFooter: [{ title: "More", links: [link("/traders"), link("/tools")] }],
    logo: null,
  }
  const site = await insertWorkspace(database, { settings: saved })
  await client.query(`INSERT INTO settings (key, settings, created_at, updated_at) VALUES ('default', $1::jsonb, now(), now())
     ON CONFLICT (key) DO UPDATE SET settings = excluded.settings`, [
    JSON.stringify({
      memberSections: saved.sections,
      roleSections: { helper: saved.sections },
      topLeftShortcuts: [link("/traders"), link("/bots")],
      adminRoute: "/traders",
      memberHomeRoute: "/trade",
    }),
  ])
  await migrate()
  await migrate()

  const sections = [
    {
      title: "Main",
      entries: [link("/trade", [link("/copy-trade?view=traders")]), link("/bots"), link("/traders-club")],
    },
  ]
  const [workspace] = await rows(`SELECT settings FROM workspaces WHERE id = '${site.id}'`)
  expect(workspace).toEqual({
    settings: { sections, publicFooter: [{ title: "More", links: [link("/tools")] }], logo: null },
  })
  const [settings] = await rows(`SELECT settings FROM settings`)
  expect(settings).toEqual({
    settings: {
      memberSections: sections,
      roleSections: { helper: sections },
      topLeftShortcuts: [link("/bots")],
      memberHomeRoute: "/trade",
    },
  })
})

it("leaves old bell notices their words and takes a dead link off", async () => {
  for (const [id, href] of [["a", "/t/sam"], ["b", "/following"], ["c", "/trade"]]) {
    await client.query(
      `INSERT INTO notifications (id, recipient_user_id, type, message, created_at) VALUES ($1, $2, 'app_activity', 'Sam closed SOL', now())`,
      [id, me]
    )
    await client.query(`INSERT INTO trade_notice_links (notice_id, href) VALUES ($1, $2)`, [id, href])
  }
  await migrate()
  expect(await rows(`SELECT notice_id, href FROM trade_notice_links ORDER BY 1`)).toEqual([
    { notice_id: "a", href: null },
    { notice_id: "b", href: null },
    { notice_id: "c", href: "/trade" },
  ])
  expect(await rows(`SELECT id FROM notifications`)).toHaveLength(3)
})
