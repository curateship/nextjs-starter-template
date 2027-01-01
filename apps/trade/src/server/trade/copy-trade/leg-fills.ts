import { and, eq, gte, sql } from "drizzle-orm"

import { db } from "@/server/trade/db"
import {
  tradeCopies,
  tradeCopyFills,
  tradeCopyLegs,
  tradeLiveFills,
  tradePaperJournal,
} from "@/server/trade/schema"

/** One fill on a position a copy is in. A price is missing only on a fill from before 31 Dec 2026. */
export type LegFill = {
  side: "buy" | "sell"
  sz: number
  px: number | null
  at: number
  byCopy: boolean
}

type LegId = { copyId: string; marketKey: string }

export const legKey = ({ copyId, marketKey }: LegId) => `${copyId} ${marketKey}`

/**
 * Every fill of a copy's wallet on a coin since the copy bought into it, the
 * copy's own and the ones made by hand, for one position or for all of them.
 * The wallet held none of the coin before, so these add up to what it holds.
 */
export async function readLegFills(only?: LegId): Promise<Map<string, LegFill[]>> {
  const leg = { copyId: tradeCopyLegs.copyId, marketKey: tradeCopyLegs.marketKey }
  const since = sql<number>`coalesce(${tradeCopyLegs.openedAt}, 0)`
  const which = and(
    eq(tradeCopyLegs.waiting, false),
    ...(only ? [eq(tradeCopyLegs.copyId, only.copyId), eq(tradeCopyLegs.marketKey, only.marketKey)] : [])
  )
  const [own, live, practice] = await Promise.all([
    db
      .select({
        ...leg,
        id: tradeCopyFills.fillId,
        side: tradeCopyFills.side,
        sz: tradeCopyFills.sz,
        px: tradeCopyFills.px,
        at: tradeCopyFills.at,
      })
      .from(tradeCopyLegs)
      .innerJoin(
        tradeCopyFills,
        and(
          eq(tradeCopyFills.copyId, tradeCopyLegs.copyId),
          eq(tradeCopyFills.marketKey, tradeCopyLegs.marketKey),
          gte(tradeCopyFills.at, since)
        )
      )
      .where(which),
    db
      .select({
        ...leg,
        id: tradeLiveFills.fillId,
        side: tradeLiveFills.side,
        sz: tradeLiveFills.sz,
        px: tradeLiveFills.px,
        at: tradeLiveFills.at,
      })
      .from(tradeCopyLegs)
      .innerJoin(tradeCopies, eq(tradeCopies.id, tradeCopyLegs.copyId))
      .innerJoin(
        tradeLiveFills,
        and(
          eq(tradeLiveFills.userId, tradeCopies.copierUserId),
          eq(tradeLiveFills.walletId, tradeCopies.copierWalletId),
          eq(tradeLiveFills.marketKey, tradeCopyLegs.marketKey),
          gte(tradeLiveFills.at, since)
        )
      )
      .where(which),
    db
      .select({
        ...leg,
        id: tradePaperJournal.id,
        side: tradePaperJournal.side,
        sz: tradePaperJournal.sz,
        px: tradePaperJournal.px,
        at: tradePaperJournal.fillTime,
      })
      .from(tradeCopyLegs)
      .innerJoin(tradeCopies, eq(tradeCopies.id, tradeCopyLegs.copyId))
      .innerJoin(
        tradePaperJournal,
        and(
          eq(tradePaperJournal.userId, tradeCopies.copierUserId),
          eq(tradePaperJournal.walletId, tradeCopies.copierWalletId),
          eq(tradePaperJournal.marketKey, tradeCopyLegs.marketKey),
          sql`${tradePaperJournal.fillTime} >= to_timestamp(${since}::double precision / 1000)`
        )
      )
      .where(which),
  ])
  const byLeg = new Map<string, LegFill[]>()
  const ownIds = new Set(own.map((fill) => `${legKey(fill)} ${fill.id}`))
  const keep = (row: LegId, fill: LegFill) => {
    const list = byLeg.get(legKey(row)) ?? []
    list.push(fill)
    byLeg.set(legKey(row), list)
  }
  for (const row of own) {
    keep(row, { side: row.side, sz: row.sz ?? 0, px: row.px, at: row.at, byCopy: true })
  }
  const others = [...live, ...practice.map((row) => ({ ...row, at: row.at.getTime() }))]
  for (const row of others) {
    if (ownIds.has(`${legKey(row)} ${row.id}`)) continue
    keep(row, { side: row.side, sz: row.sz, px: row.px, at: row.at, byCopy: false })
  }
  return byLeg
}
