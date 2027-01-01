import { and, count, eq, isNotNull, isNull } from "drizzle-orm"

import { COPYING_HREF } from "@/lib/copy-trade/copy-trade-search"
import { hearingNow } from "@/lib/copy-trade/listen-state"
import { followsTheTrader } from "@/server/trade/copy-engine"
import { loadListening, theSettings } from "@/server/trade/copy-trade/settings"
import { db } from "@/server/trade/db"
import { clockText, durationText } from "@/server/trade/engine-health"
import { writeTradeNotice } from "@/server/trade/notices"
import { tradeCopies, tradeCopyTradeSettings, tradeTraderMarks } from "@/server/trade/schema"

/** The line drops now and then and opens again by itself. Only past this is it news. */
const DEAF_AFTER_MS = 5 * 60_000

/**
 * The bell for Copy trade's own line: one notice once it has been down for five
 * minutes, and one when it is back.
 *
 * The shell's background pass calls this beside `monitorTradingEngine`. While
 * the trading engine itself is silent nothing is counted or said, because the
 * engine has a notice of its own. Both moments are claimed in the settings row,
 * so two copies of the website never say one thing twice.
 */
export async function monitorHearing(now = Date.now()): Promise<void> {
  const [{ listen, state }, [saved]] = await Promise.all([
    loadListening(),
    db
      .select({ since: tradeCopyTradeSettings.deafSince, saidAt: tradeCopyTradeSettings.deafSaidAt })
      .from(tradeCopyTradeSettings)
      .where(theSettings),
  ])
  const hearing = hearingNow(listen, state, now)
  if (!saved || hearing === "starting") return

  if (hearing === "down") {
    const since = saved.since ?? state.heardAt ?? state.startedAt ?? now
    if (saved.since === null) {
      await db
        .update(tradeCopyTradeSettings)
        .set({ deafSince: since })
        .where(and(theSettings, isNull(tradeCopyTradeSettings.deafSince)))
    }
    if (saved.saidAt !== null || now - since < DEAF_AFTER_MS) return
    const [mine] = await db
      .update(tradeCopyTradeSettings)
      .set({ deafSaidAt: now })
      .where(and(theSettings, isNull(tradeCopyTradeSettings.deafSaidAt)))
      .returning({ id: tradeCopyTradeSettings.id })
    if (!mine) return
    await tell((copies) => ({
      title: "Trade stopped hearing trades",
      body: `The line to Hyperliquid has been down since ${clockText(since)}. ${
        copies === 0
          ? "You get no notices of your favorites until it is back."
          : `${copies === 1 ? "Your copy can't follow its trader" : `${copies} copies can't follow their traders`} until it is back.`
      }`,
      level: "warning",
      meta: [`Down since ${clockText(since)}`, ...(copies ? [copyCount(copies)] : [])],
      noticeKey: `copy-deaf:${since}`,
    }))
    return
  }

  if (saved.since === null) return
  const { since, saidAt } = saved
  const [mine] = await db
    .update(tradeCopyTradeSettings)
    .set({ deafSince: null, deafSaidAt: null })
    .where(and(theSettings, eq(tradeCopyTradeSettings.deafSince, since)))
    .returning({ id: tradeCopyTradeSettings.id })
  // Switched off, or back before anybody was told.
  if (!mine || saidAt === null || hearing === "off") return
  const lasted = durationText(now - since)
  await tell((copies) => ({
    title: "Trade hears trades again",
    body: `The line to Hyperliquid was down for ${lasted}.${
      copies === 0
        ? ""
        : " Your copies now sell what their traders sold meanwhile. A trade opened more than 5 minutes ago is not copied."
    }`,
    level: "info",
    meta: [`Down for ${lasted}`, ...(copies ? [copyCount(copies)] : [])],
    noticeKey: `copy-hears-again:${since}`,
  }))
}

const copyCount = (copies: number) => `${copies} ${copies === 1 ? "copy" : "copies"}`

/** Everybody who copies or follows a trader, each with how many copies of theirs listen. */
async function tell(
  words: (copies: number) => {
    title: string
    body: string
    level: "info" | "warning"
    meta: string[]
    noticeKey: string
  }
): Promise<void> {
  const [copiers, followers] = await Promise.all([
    db
      .select({ userId: tradeCopies.copierUserId, copies: count() })
      .from(tradeCopies)
      .where(and(followsTheTrader, isNotNull(tradeCopies.traderAddress)))
      .groupBy(tradeCopies.copierUserId),
    db
      .selectDistinct({ userId: tradeTraderMarks.userId })
      .from(tradeTraderMarks)
      .where(isNotNull(tradeTraderMarks.followingSince)),
  ])
  const copiesOf = new Map(followers.map(({ userId }) => [userId, 0]))
  for (const { userId, copies } of copiers) copiesOf.set(userId, copies)
  for (const [userId, copies] of copiesOf) {
    const said = words(copies)
    await writeTradeNotice({ ...said, userId, headline: said.title, kind: "system", href: COPYING_HREF })
  }
}
