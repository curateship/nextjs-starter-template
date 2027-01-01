import { and, eq, lte, or, sql } from "drizzle-orm"

import { db, type CustomShellDb } from "@/server/db"
import { theSettings } from "@/server/trade/copy-trade/settings"
import { tradeCopyTradeSettings } from "@/server/trade/schema"

/**
 * Copy trade's own small part of what Hyperliquid lets this server ask.
 *
 * Hyperliquid allows 1,200 a minute for the whole server, and the engine that
 * places real orders needs it. Copy trade takes at most a quarter, 300, and
 * counts it in the database because the website and the worker both ask from
 * the same address and neither can see the other's memory.
 *
 * **A wallet somebody just opened comes first.** The nightly reads stop at
 * 240, room for two pages of trades, and each new minute they let whoever is
 * looking at a wallet ask before they do.
 *
 * **One refusal stops all of it.** Hyperliquid refuses when the server as a
 * whole has asked too much, which means trading is about to be refused too.
 * The wait starts at a minute and doubles, up to sixteen. It is Copy trade's
 * own wait: `rationing.ts` would also hold back the reads the engine makes.
 */
const PER_MINUTE = 300
const NIGHTLY_PER_MINUTE = 240
const MINUTE_MS = 60_000
const LONGEST_HOLD_MINUTES = 16
/** How far into a new minute each side asks again. */
const ASKS_AFTER_MS = { person: 50, background: 2_000 } as const

/** Who is asking: somebody looking at a wallet, or the reads in the background. */
export type ReadFor = "person" | "background"

const minuteOf = (now: number) => Math.floor(now / MINUTE_MS)

/** Takes a cost out of this minute's allowance, or says there is no room. */
export async function takeAllowance(
  cost: number,
  who: ReadFor,
  now: number = Date.now(),
  database: CustomShellDb = db
): Promise<boolean> {
  const minute = minuteOf(now)
  const most = who === "person" ? PER_MINUTE : NIGHTLY_PER_MINUTE
  const sameMinute = eq(tradeCopyTradeSettings.spentMinute, minute)
  const rows = await database
    .update(tradeCopyTradeSettings)
    .set({
      spent: sql`case when ${sameMinute} then ${tradeCopyTradeSettings.spent} + ${cost} else ${cost} end`,
      spentMinute: minute,
    })
    .where(
      and(
        theSettings,
        lte(tradeCopyTradeSettings.holdUntil, now),
        or(
          sql`${tradeCopyTradeSettings.spentMinute} < ${minute}`,
          and(sameMinute, lte(tradeCopyTradeSettings.spent, most - cost))
        )
      )
    )
    .returning({ id: tradeCopyTradeSettings.id })
  return rows.length > 0
}

/**
 * Gives back what a page did not cost. A page is taken at its full price,
 * because how many rows come back is only known afterwards.
 */
export async function giveBackAllowance(
  cost: number,
  now: number = Date.now(),
  database: CustomShellDb = db
): Promise<void> {
  if (cost <= 0) return
  await database
    .update(tradeCopyTradeSettings)
    .set({ spent: sql`greatest(0, ${tradeCopyTradeSettings.spent} - ${cost})` })
    .where(
      and(theSettings, eq(tradeCopyTradeSettings.spentMinute, minuteOf(now)))
    )
}

/** Hyperliquid refused: nothing asks again until the wait is over. */
export async function holdReads(
  now: number = Date.now(),
  database: CustomShellDb = db
): Promise<void> {
  await database
    .update(tradeCopyTradeSettings)
    .set({
      refusals: sql`${tradeCopyTradeSettings.refusals} + 1`,
      holdUntil: sql`${now}::bigint + ${MINUTE_MS} * least(${LONGEST_HOLD_MINUTES}, power(2, least(10, ${tradeCopyTradeSettings.refusals})))::bigint`,
    })
    .where(theSettings)
}

/** An answer came back, so the next refusal starts from a minute again. */
export async function readsAreFine(database: CustomShellDb = db): Promise<void> {
  await database
    .update(tradeCopyTradeSettings)
    .set({ refusals: 0 })
    .where(and(theSettings, sql`${tradeCopyTradeSettings.refusals} > 0`))
}

/** There was no room for a read inside the time its caller could wait. */
export class NoAllowance extends Error {
  constructor() {
    super("COPY_TRADE_READS_BUSY")
  }
}

/**
 * Asks Hyperliquid one thing, once there is room for it.
 *
 * `waitMs` is how long the caller can stand in line. Between tries it sleeps
 * to the start of the next minute, when the allowance starts again.
 */
export async function askHyperliquid<Answer>(
  ask: () => Promise<Answer>,
  options: {
    cost: number
    who: ReadFor
    waitMs: number
    isRefused: (error: unknown) => boolean
    /** What it really cost, when that is known only afterwards. */
    realCost?: (answer: Answer) => number
  }
): Promise<Answer> {
  const giveUpAt = Date.now() + options.waitMs
  while (!(await takeAllowance(options.cost, options.who))) {
    const now = Date.now()
    const nextMinute = (minuteOf(now) + 1) * MINUTE_MS + ASKS_AFTER_MS[options.who]
    if (nextMinute > giveUpAt) throw new NoAllowance()
    await new Promise((resolve) => setTimeout(resolve, nextMinute - now))
  }
  const askedAt = Date.now()
  try {
    const answer = await ask()
    await readsAreFine()
    if (options.realCost) {
      await giveBackAllowance(options.cost - options.realCost(answer), askedAt)
    }
    return answer
  } catch (error) {
    if (options.isRefused(error)) await holdReads()
    throw error
  }
}
