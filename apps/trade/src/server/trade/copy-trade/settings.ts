import { eq, sql } from "drizzle-orm"

import { readCopyBudget } from "@/lib/copy-trade/rule-sets"
import { readListenState, type ListenState } from "@/lib/copy-trade/listen-state"
import { ratingWeightsProblem, readTraderRules, type TraderRules } from "@/lib/copy-trade/rules"
import { db, type CustomShellDb } from "@/server/db"
import { refuse } from "@/server/trade/copy-trade/choices"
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

/** The most money in all copies at once, or null for no limit. */
export async function loadCopyBudget(database: CustomShellDb = db): Promise<number | null> {
  const [row] = await database
    .select({ copies: tradeCopyTradeSettings.copies })
    .from(tradeCopyTradeSettings)
    .where(theSettings)
  return readCopyBudget(row?.copies)
}

/** The other numbers in that field stay: an account's first set of trade rules is made from them. */
export async function saveCopyBudget(
  budgetUsd: number | null,
  database: CustomShellDb = db
): Promise<void> {
  await database
    .update(tradeCopyTradeSettings)
    .set({ copies: sql`${tradeCopyTradeSettings.copies} || ${JSON.stringify({ budgetUsd })}::jsonb` })
    .where(theSettings)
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
    .set({ listen, listenState: {}, deafSince: null, deafSaidAt: null })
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
    const changed = { ...readTraderRules(row?.rules), ...change }
    const problem = ratingWeightsProblem(changed)
    if (problem) throw refuse(problem)
    const rules = readTraderRules(changed)
    await tx.update(tradeCopyTradeSettings).set({ rules }).where(theSettings)
    return rules
  })
}
