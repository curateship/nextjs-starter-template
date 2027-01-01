import { eq, sql } from "drizzle-orm"

import { averageCost, coinsOfCopy } from "@/lib/copy-trade/copies"
import { measureOpenTrade, type OpenTrade } from "@/lib/copy-trade/open-trades"
import { dayKeyOf, dayStart } from "@/lib/trade/pnl/periods"
import { pauseCopiesPastTheirLimit } from "@/server/trade/copy-engine"
import { legKey, readLegFills } from "@/server/trade/copy-trade/leg-fills"
import { db } from "@/server/trade/db"
import { pushedMarks } from "@/server/trade/live-marks"
import { tradeCopyLegs, tradeCopyOpen } from "@/server/trade/schema"

/**
 * Writes what every copy still holds and is up or down on it, then pauses the
 * copies whose closed and open trades together reached their loss limit. The
 * engine calls it every few seconds.
 *
 * It asks no exchange for anything. The prices are the ones Hyperliquid pushes
 * to the engine anyway, and what a copy holds comes out of the fills Trade has
 * written down, which add up to the position because the wallet held none of
 * the coin before.
 */
export async function measureOpenTrades(now = Date.now()): Promise<void> {
  const [legs, saved] = await Promise.all([
    db.select().from(tradeCopyLegs).where(eq(tradeCopyLegs.waiting, false)),
    db.select().from(tradeCopyOpen),
  ])
  if (legs.length === 0 && saved.length === 0) return
  const fills = await readLegFills()
  const before = new Map(saved.map((row) => [legKey(row), row]))
  const { marks } = pushedMarks([...new Set(legs.map((leg) => leg.marketKey))])
  const today = dayKeyOf(now)
  const clock = { at: now, today, dayStart: dayStart(today) }

  const rows: (OpenTrade & { copyId: string; marketKey: string })[] = []
  const held = new Set<string>()
  for (const leg of legs) {
    const { copyId, marketKey } = leg
    const key = legKey(leg)
    held.add(key)
    const all = fills.get(key) ?? []
    const own = all.filter((fill) => fill.byCopy)
    const net = all.reduce((sum, fill) => sum + (fill.side === "buy" ? fill.sz : -fill.sz), 0)
    const { coins } = coinsOfCopy(all, net)
    // Nothing bought yet, and nothing from earlier today to keep.
    if (coins === 0 && !before.has(key)) continue
    rows.push({
      copyId,
      marketKey,
      ...measureOpenTrade(before.get(key), {
        openedAt: leg.openedAt ?? 0,
        coins: Math.sign(net) * coins || 0,
        cost: averageCost(own.flatMap(({ px, ...fill }) => (px === null ? [] : [{ ...fill, px }]))),
        px: marks.get(marketKey) ?? null,
        ...clock,
      }),
    })
  }
  const gone: typeof saved = []
  for (const row of saved) {
    if (held.has(legKey(row))) continue
    // A trade that ended today still counts for today.
    if (row.day !== today) gone.push(row)
    else if (row.coins !== 0) {
      rows.push({ ...row, ...measureOpenTrade(row, { ...row, coins: 0, cost: null, px: null, ...clock }) })
    }
  }
  if (rows.length > 0) {
    await db
      .insert(tradeCopyOpen)
      .values(rows)
      .onConflictDoUpdate({
        target: [tradeCopyOpen.copyId, tradeCopyOpen.marketKey],
        set: {
          openedAt: sql`excluded.opened_at`,
          coins: sql`excluded.coins`,
          px: sql`excluded.px`,
          pxAt: sql`excluded.px_at`,
          openUsd: sql`excluded.open_usd`,
          day: sql`excluded.day`,
          dayCoins: sql`excluded.day_coins`,
          dayUsd: sql`excluded.day_usd`,
        },
      })
  }
  for (const { copyId, marketKey } of gone) {
    await db
      .delete(tradeCopyOpen)
      .where(sql`${tradeCopyOpen.copyId} = ${copyId} and ${tradeCopyOpen.marketKey} = ${marketKey}`)
  }
  await pauseCopiesPastTheirLimit()
}
