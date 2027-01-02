import { and, eq, inArray, sql } from "drizzle-orm"

import { copyHref } from "@/lib/copy-trade/copy-trade-search"
import { traderName } from "@/lib/copy-trade/trader-names"
import { marketSymbol } from "@/lib/protocols/contracts"
import type { PaperJournalEntry } from "@/lib/trade/paper"
import { dayKeyOf } from "@/lib/trade/pnl/periods"
import { ANNOUNCED_IF_NEWER_MS, fillNoticeWords } from "@/lib/trade/trade-notice-words"
import type { TradeWallet } from "@/lib/trade/wallets"
import { copiesOfOrders, writeCopyNote } from "@/server/trade/copy-ledger"
import { db, outsideWalletPlanWrite, type CustomShellDb } from "@/server/trade/db"
import { recordEngineError } from "@/server/trade/engine-errors"
import { writeTradeNotice } from "@/server/trade/notices"
import { tradeCopies, tradePaperJournal, tradeTraderListings, tradeWallets } from "@/server/trade/schema"

/**
 * The bells a copy rings: it can't buy, and a practice copy traded. A real
 * wallet rings for every fill already, in `live-fills.ts`.
 *
 * Nothing here throws. A lost notice is never a reason to stop a copy.
 */

/** The reason alone: one sentence about two coins, or with other numbers in it, is one reason. */
function reasonOf(why: string, coin: string): string {
  const name = coin.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  return why.replace(new RegExp(`(?<!\\w)${name}(?!\\w)`, "g"), "").replace(/\d[\d.,]*/g, "#")
}

/**
 * A copy's buy was refused. Once a day for each copy and reason, and never for
 * a trade the copier's own rules skipped.
 */
export async function ringCantBuy(input: { copyId: string; marketKey: string; why: string }): Promise<void> {
  try {
    const [copy] = await db
      .select({
        userId: tradeCopies.copierUserId,
        address: tradeCopies.traderAddress,
        name: tradeTraderListings.name,
        wallet: tradeWallets.label,
      })
      .from(tradeCopies)
      .innerJoin(
        tradeWallets,
        and(eq(tradeWallets.userId, tradeCopies.copierUserId), eq(tradeWallets.id, tradeCopies.copierWalletId))
      )
      .leftJoin(tradeTraderListings, eq(tradeTraderListings.address, tradeCopies.traderAddress))
      .where(eq(tradeCopies.id, input.copyId))
    if (!copy?.address) return
    const coin = marketSymbol(input.marketKey)
    await writeTradeNotice({
      userId: copy.userId,
      title: `Copying ${traderName({ address: copy.address, name: copy.name })} can't buy ${coin}`,
      body: `${input.why} This copy uses the wallet ${copy.wallet}.`,
      level: "warning",
      href: copyHref(input.copyId),
      noticeKey: JSON.stringify(["copy-cant-buy", input.copyId, dayKeyOf(Date.now()), reasonOf(input.why, coin)]),
      once: true,
    })
  } catch (error) {
    recordEngineError("copy-trade", "The bell for a copy that can't buy failed", error)
  }
}

/**
 * The same with its Journal row, from inside an engine pass. It is not waited
 * for: the pass holds the wallet, and the Journal row needs it too.
 */
export function sayCantBuy(input: { copyId: string; marketKey: string; why: string }): void {
  void outsideWalletPlanWrite(async () => {
    await writeCopyNote({ copyId: input.copyId, marketKey: input.marketKey, note: input.why })
    await ringCantBuy(input)
  })
}

/**
 * The entry and exit notices of practice copies with Bell for practice trades
 * on, once for each order, in the save that writes the fills down.
 */
export async function ringForPracticeFills(
  database: CustomShellDb,
  userId: string,
  wallet: Pick<TradeWallet, "id" | "label">,
  fills: readonly Pick<PaperJournalEntry, "orderId" | "fillTime">[]
): Promise<void> {
  const cutoff = Date.now() - ANNOUNCED_IF_NEWER_MS
  const orderIds = [
    ...new Set(fills.flatMap((fill) => (fill.orderId && fill.fillTime >= cutoff ? [fill.orderId] : []))),
  ]
  if (orderIds.length === 0) return
  try {
    // A step of its own, or a failed notice would undo the fills themselves.
    await database.transaction(async (tx) => {
      const copied = await copiesOfOrders(tx, userId, wallet.id, orderIds)
      const ringing = [...copied].flatMap(([orderId, copy]) => (copy.practiceBell ? [orderId] : []))
      if (ringing.length === 0) return
      const orders = await tx
        .select({
          orderId: tradePaperJournal.orderId,
          marketKey: tradePaperJournal.marketKey,
          side: tradePaperJournal.side,
          px: sql<number>`sum(${tradePaperJournal.px} * ${tradePaperJournal.sz}) / nullif(sum(${tradePaperJournal.sz}), 0)`.mapWith(Number),
          sz: sql<number>`sum(${tradePaperJournal.sz})`.mapWith(Number),
          closedPnl: sql<number>`sum(${tradePaperJournal.closedPnl})`.mapWith(Number),
        })
        .from(tradePaperJournal)
        .where(
          and(
            eq(tradePaperJournal.userId, userId),
            eq(tradePaperJournal.walletId, wallet.id),
            inArray(tradePaperJournal.orderId, ringing)
          )
        )
        .groupBy(tradePaperJournal.orderId, tradePaperJournal.marketKey, tradePaperJournal.side)
      for (const { orderId, ...order } of orders) {
        const copy = orderId ? copied.get(orderId) : undefined
        if (!copy) continue
        await writeTradeNotice({
          userId,
          href: copyHref(copy.copyId),
          database: tx,
          noticeKey: JSON.stringify(["practice-copy-fill", wallet.id, orderId]),
          ...fillNoticeWords({
            ...order,
            // A sale at the very price it bought at banks nothing, so the order says it was one.
            // An order from before orders said so leaves it to the money.
            dir: copy.part === null ? "" : copy.part === "sell" ? "Close" : "Open",
            liquidation: false,
            walletLabel: wallet.label,
            practice: true,
            copiedFrom: copy.trader,
          }),
        })
      }
    })
  } catch (error) {
    recordEngineError("copy-trade", "The bell for a practice copy's trade failed", error)
  }
}
