import { and, gt, inArray, isNotNull, isNull, lt, or, sql } from "drizzle-orm"

import type { TraderDownload } from "@/lib/copy-trade/download-status"
import { db, type CustomShellDb } from "@/server/db"
import { CLAIM_MS, isBeingRead } from "@/server/trade/copy-trade/read-trader"
import { tradeTraderMarks, tradeTraderRecords } from "@/server/trade/schema"

/** The Status column of the Traders table: whether a wallet's trades are in Trade yet. Nothing here asks Hyperliquid anything. */

const records = tradeTraderRecords
const marks = tradeTraderMarks

/** A wallet whose trades are kept: somebody opened it, added it or made it a favorite. */
export const isTouched = or(isNotNull(marks.followingSince), isNotNull(marks.addedAt), isNotNull(marks.openedAt))

// A statement inside another keeps its table names, which a list of one table drops.
const touchedByAnyone = sql`exists (select 1 from ${marks} where ${marks.address} = ${records.address} and ${isTouched})`

/** What a record has to hold for its status. */
export const downloadFields = {
  readAt: records.readAt,
  triedAt: records.triedAt,
  readError: records.readError,
  progress: records.progress,
  keepsTrades: records.keepsTrades,
  touched: sql<boolean>`(${touchedByAnyone})`,
}

export type DownloadFacts = Pick<
  typeof records.$inferSelect,
  "readAt" | "triedAt" | "readError" | "progress" | "keepsTrades"
> & { touched: boolean }

export function downloadOf(facts: DownloadFacts, now: number): TraderDownload {
  if (isBeingRead(facts, now)) return { state: "downloading", ...(facts.progress ?? { fills: 0, backTo: null }) }
  if (facts.readError) return { state: "failed", why: facts.readError }
  if (facts.readAt && facts.keepsTrades) return { state: "downloaded", at: facts.readAt.getTime() }
  if (facts.touched) return { state: "waiting" }
  return facts.readAt ? { state: "totals", at: facts.readAt.getTime() } : { state: "none" }
}

/** How the wallets asked about stand, and every wallet being read this moment. */
export async function loadDownloads(
  addresses: readonly string[],
  database: CustomShellDb = db,
  now: number = Date.now()
): Promise<Record<string, TraderDownload>> {
  const rows = await database
    .select({ address: records.address, ...downloadFields })
    .from(records)
    .where(
      or(
        and(
          gt(records.triedAt, new Date(now - CLAIM_MS)),
          isNull(records.readError),
          or(isNull(records.readAt), lt(records.readAt, records.triedAt))
        ),
        addresses.length ? inArray(records.address, [...addresses]) : undefined
      )
    )
  return Object.fromEntries(rows.map(({ address, ...facts }) => [address, downloadOf(facts, now)]))
}
