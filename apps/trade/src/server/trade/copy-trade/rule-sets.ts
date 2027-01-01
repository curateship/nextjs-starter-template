import { randomUUID } from "node:crypto"
import { and, asc, eq } from "drizzle-orm"

import {
  COPY_RULES,
  defaultRuleSet,
  FIRST_RULE_SET,
  readCopyRules,
  RULE_SET_NAME_MAX,
  type CopyRules,
  type CopyRuleSet,
} from "@/lib/copy-trade/rule-sets"
import { db, type CustomShellDb } from "@/server/db"
import { checkedChoices, refuse } from "@/server/trade/copy-trade/choices"
import { theSettings } from "@/server/trade/copy-trade/settings"
import { tradeCopyRuleSets, tradeCopyTradeSettings } from "@/server/trade/schema"

/**
 * An account's sets of trade rules. One of them is always the default, which
 * the database holds to at most one and this file never lets go.
 */

const MOST_SETS = 20

const ERRORS = {
  gone: "That set no longer exists.",
  needsName: "Give the set a name.",
  nameTaken: "You already have a set with that name.",
  tooMany: `You can keep up to ${MOST_SETS} sets.`,
  isDefault: "New copies start with this set. Use another one for new copies first.",
} as const

const mine = (userId: string, id: string) =>
  and(eq(tradeCopyRuleSets.id, id), eq(tradeCopyRuleSets.userId, userId))

async function readSets(userId: string, database: CustomShellDb): Promise<CopyRuleSet[]> {
  const rows = await database
    .select()
    .from(tradeCopyRuleSets)
    .where(eq(tradeCopyRuleSets.userId, userId))
    .orderBy(asc(tradeCopyRuleSets.createdAt), asc(tradeCopyRuleSets.id))
  return rows.map(({ id, name, isDefault, rules }) => ({ id, name, isDefault, rules: readCopyRules(rules) }))
}

/**
 * The account's sets, oldest first. An account with none gets its first one
 * here, from the numbers New copies start with held before there were sets.
 */
export async function loadRuleSets(userId: string, database: CustomShellDb = db): Promise<CopyRuleSet[]> {
  const sets = await readSets(userId, database)
  if (sets.length > 0) return sets
  const [row] = await database
    .select({ copies: tradeCopyTradeSettings.copies })
    .from(tradeCopyTradeSettings)
    .where(theSettings)
  await database
    .insert(tradeCopyRuleSets)
    .values({ id: randomUUID(), userId, name: FIRST_RULE_SET, rules: readCopyRules(row?.copies), isDefault: true })
    // Two screens opened at once each try to make it.
    .onConflictDoNothing()
  return await readSets(userId, database)
}

/** What a new copy starts with. */
export async function loadDefaultRules(userId: string, database: CustomShellDb = db): Promise<CopyRules> {
  return defaultRuleSet(await loadRuleSets(userId, database))?.rules ?? COPY_RULES
}

function setName(typed: string): string {
  const name = typed.trim().replace(/\s+/g, " ").slice(0, RULE_SET_NAME_MAX)
  if (!name) throw refuse(ERRORS.needsName)
  return name
}

const isTaken = (error: unknown) => (error as { cause?: { code?: string } } | null)?.cause?.code === "23505"

/** A new set, holding what another one holds. */
export async function createRuleSet(
  userId: string,
  input: { name: string; likeId: string },
  database: CustomShellDb = db
): Promise<{ id: string; sets: CopyRuleSet[] }> {
  const name = setName(input.name)
  const sets = await loadRuleSets(userId, database)
  if (sets.length >= MOST_SETS) throw refuse(ERRORS.tooMany)
  const like = sets.find((set) => set.id === input.likeId)
  if (!like) throw refuse(ERRORS.gone)
  const [made] = await database
    .insert(tradeCopyRuleSets)
    .values({ id: randomUUID(), userId, name, rules: like.rules })
    .onConflictDoNothing()
    .returning({ id: tradeCopyRuleSets.id })
  if (!made) throw refuse(ERRORS.nameTaken)
  return { id: made.id, sets: await readSets(userId, database) }
}

/** Saves the name, the rules or both. Copies already running change nothing. */
export async function saveRuleSet(
  userId: string,
  id: string,
  change: { name?: string; rules?: CopyRules },
  database: CustomShellDb = db
): Promise<CopyRuleSet> {
  const values = {
    ...(change.name === undefined ? {} : { name: setName(change.name) }),
    ...(change.rules ? { rules: await checkedChoices({ walletId: "any", ...change.rules }) } : {}),
    updatedAt: new Date(),
  }
  try {
    const [saved] = await database.update(tradeCopyRuleSets).set(values).where(mine(userId, id)).returning()
    if (!saved) throw refuse(ERRORS.gone)
    return { id: saved.id, name: saved.name, isDefault: saved.isDefault, rules: readCopyRules(saved.rules) }
  } catch (error) {
    if (isTaken(error)) throw refuse(ERRORS.nameTaken, error)
    throw error
  }
}

/** New copies start with this set from now on. */
export async function makeRuleSetDefault(
  userId: string,
  id: string,
  database: CustomShellDb = db
): Promise<CopyRuleSet[]> {
  await database.transaction(async (tx) => {
    // All of the account's sets are held, so two picks land one after the other.
    const held = await tx
      .select({ id: tradeCopyRuleSets.id })
      .from(tradeCopyRuleSets)
      .where(eq(tradeCopyRuleSets.userId, userId))
      .for("update")
    if (!held.some((set) => set.id === id)) throw refuse(ERRORS.gone)
    await tx.update(tradeCopyRuleSets).set({ isDefault: false }).where(eq(tradeCopyRuleSets.userId, userId))
    await tx.update(tradeCopyRuleSets).set({ isDefault: true }).where(mine(userId, id))
  })
  return await readSets(userId, database)
}

export async function deleteRuleSet(
  userId: string,
  id: string,
  database: CustomShellDb = db
): Promise<CopyRuleSet[]> {
  const gone = await database
    .delete(tradeCopyRuleSets)
    .where(and(mine(userId, id), eq(tradeCopyRuleSets.isDefault, false)))
    .returning({ id: tradeCopyRuleSets.id })
  const sets = await readSets(userId, database)
  if (gone.length === 0) throw refuse(sets.some((set) => set.id === id) ? ERRORS.isDefault : ERRORS.gone)
  return sets
}
