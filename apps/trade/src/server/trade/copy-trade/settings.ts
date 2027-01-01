import { eq } from "drizzle-orm"

import {
  copyDefaultsSchema,
  readCopyDefaults,
  type CopyDefaults,
} from "@/lib/copy-trade/copy-defaults"
import { readListenState, type ListenState } from "@/lib/copy-trade/listen-state"
import { readTraderRules, type TraderRules } from "@/lib/copy-trade/rules"
import { db, type CustomShellDb } from "@/server/db"
import { realMoneyCopying } from "@/server/trade/copy-ledger"
import { tradeCopyTradeSettings } from "@/server/trade/schema"

/** The one row of Copy trade's settings. The migration makes it. */
export const SETTINGS_ID = "copy-trade"

export const theSettings = eq(tradeCopyTradeSettings.id, SETTINGS_ID)

export async function loadTraderRules(
  database: CustomShellDb = db
): Promise<TraderRules> {
  const [row] = await database
    .select({ rules: tradeCopyTradeSettings.rules })
    .from(tradeCopyTradeSettings)
    .where(theSettings)
  return readTraderRules(row?.rules)
}

/** What a new copy starts with, and the most money in all copies at once. */
export async function loadCopyDefaults(
  database: CustomShellDb = db
): Promise<CopyDefaults> {
  const [row] = await database
    .select({ copies: tradeCopyTradeSettings.copies })
    .from(tradeCopyTradeSettings)
    .where(theSettings)
  return readCopyDefaults(row?.copies)
}

/** Saves the fields given and keeps the rest. */
export async function saveCopyDefaults(
  change: Partial<CopyDefaults>,
  database: CustomShellDb = db
): Promise<CopyDefaults> {
  return await database.transaction(async (tx) => {
    const [row] = await tx
      .select({ copies: tradeCopyTradeSettings.copies })
      .from(tradeCopyTradeSettings)
      .where(theSettings)
      .for("update")
    const copies = copyDefaultsSchema.parse({ ...readCopyDefaults(row?.copies), ...change })
    await tx.update(tradeCopyTradeSettings).set({ copies }).where(theSettings)
    return copies
  })
}

/** The Listen to every coin switch, and what the listener last said. */
export async function loadListening(
  database: CustomShellDb = db
): Promise<{ listen: boolean; state: ListenState }> {
  const [row] = await database
    .select({
      listen: tradeCopyTradeSettings.listen,
      state: tradeCopyTradeSettings.listenState,
    })
    .from(tradeCopyTradeSettings)
    .where(theSettings)
  return { listen: row?.listen ?? false, state: readListenState(row?.state) }
}

export async function setListening(
  listen: boolean,
  database: CustomShellDb = db
): Promise<void> {
  await database
    .update(tradeCopyTradeSettings)
    // What the last run said is not true of the next one.
    .set({ listen, listenState: {} })
    .where(theSettings)
}

export async function saveListenState(
  listenState: ListenState,
  database: CustomShellDb = db
): Promise<void> {
  await database
    .update(tradeCopyTradeSettings)
    .set({ listenState })
    .where(theSettings)
}

export type CopyTradeSettings = {
  rules: TraderRules
  copies: CopyDefaults
  realMoney: boolean
  listening: { listen: boolean; state: ListenState }
}

/** Everything Settings, Copy trade shows. */
export async function loadCopyTradeSettings(): Promise<CopyTradeSettings> {
  const [rules, copies, realMoney, listening] = await Promise.all([
    loadTraderRules(),
    loadCopyDefaults(),
    realMoneyCopying(),
    loadListening(),
  ])
  return { rules, copies, realMoney, listening }
}

/** Saves the fields given and keeps the rest. */
export async function saveTraderRules(
  change: Partial<TraderRules>,
  database: CustomShellDb = db
): Promise<TraderRules> {
  return await database.transaction(async (tx) => {
    const [row] = await tx
      .select({ rules: tradeCopyTradeSettings.rules })
      .from(tradeCopyTradeSettings)
      .where(theSettings)
      .for("update")
    const rules = readTraderRules({ ...readTraderRules(row?.rules), ...change })
    await tx.update(tradeCopyTradeSettings).set({ rules }).where(theSettings)
    return rules
  })
}
