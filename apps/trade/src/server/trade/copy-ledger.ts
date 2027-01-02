import { randomUUID } from "node:crypto"

import { and, desc, eq, inArray, isNull } from "drizzle-orm"

import type { WalletOrderFill } from "@/lib/protocols/contracts"
import { marketKey as marketKeyOf, parseMarketKey } from "@/lib/protocols/contracts"
import type { CopyNote, CopyOrderPart } from "@/lib/trade/copy/copy-rules"
import type { LiveTrade } from "@/lib/trade/live-trades"
import type { TradeSide } from "@/lib/trade/paper"
import { coinsOfCopy } from "@/lib/copy-trade/copies"
import { shortAddress, traderName } from "@/lib/copy-trade/trader-names"
import type { WatchPlan } from "@/lib/trade/watch-order"
import type { TradeWallet } from "@/lib/trade/wallets"
import { legKey, readLegFills } from "@/server/trade/copy-trade/leg-fills"
import { db, type CustomShellDb } from "@/server/trade/db"
import { recordEngineError } from "@/server/trade/engine-errors"
import { bumpTradeHistory } from "@/server/trade/history-version"
import {
  tradeCopies,
  tradeCopyConfig,
  tradeCopyFills,
  tradeCopyLegs,
  tradeCopyNotes,
  tradeCopyOrders,
  tradeLiveFills,
  tradeTraderListings,
} from "@/server/trade/schema"

/**
 * The record of copying: which orders a copy sent, one row per copied fill,
 * the copies that did not happen, and the switch for real money.
 *
 * **The fill rows are the only record of what a copy made.** Its result, its
 * loss limit and its speed all add these rows up.
 *
 * Kept apart from the rest of copying so the two places that write fills, the
 * practice engine's save and the real fills sweep, can call it without pulling
 * in the order-placing code.
 */

const SWITCH_TTL_MS = 10_000
const SWITCH_ROW = "default"
let cachedSwitch: { at: number; on: boolean } | null = null

/** Whether copies may use real money, read at most every 10 seconds. */
export async function realMoneyCopying(
  database: CustomShellDb = db
): Promise<boolean> {
  if (cachedSwitch && Date.now() - cachedSwitch.at < SWITCH_TTL_MS) {
    return cachedSwitch.on
  }
  const [row] = await database
    .select({ on: tradeCopyConfig.realMoney })
    .from(tradeCopyConfig)
    .where(eq(tradeCopyConfig.id, SWITCH_ROW))
  cachedSwitch = { at: Date.now(), on: row?.on ?? false }
  return cachedSwitch.on
}

/** Writes the switch. `switchRealMoneyCopies` in `copies.ts` also pauses the copies it covers. */
export async function setRealMoneyCopying(
  realMoney: boolean,
  database: CustomShellDb = db
): Promise<void> {
  await database
    .insert(tradeCopyConfig)
    .values({ id: SWITCH_ROW, realMoney })
    .onConflictDoUpdate({
      target: tradeCopyConfig.id,
      set: { realMoney, updatedAt: new Date() },
    })
  cachedSwitch = null
}

/** Which copy an order belongs to, the trader's trade it answers, and what it is for. */
export type CopyOrderOwner = {
  copyId: string
  traderTrade?: WatchPlan["traderTrade"]
  /** Left out for a close the exchange forced. */
  part?: CopyOrderPart
}

export function copyOf(plan: WatchPlan): CopyOrderOwner | null {
  if (!plan.copyId) return null
  return {
    copyId: plan.copyId,
    traderTrade: plan.traderTrade,
    // A copy opens only where the wallet holds none of the coin.
    part: plan.reduceOnly ? "sell" : plan.heldAtStart > 1e-9 ? "add" : "open",
  }
}

/** A copy's order, as the bell says it. */
export type CopiedOrder = {
  copyId: string
  /** The trader's Hyperliquid name, or their shortened address. */
  trader: string
  /** Null on an order from before 1 Jan 2027. */
  part: CopyOrderPart | null
  practiceBell: boolean
}

/** The orders among these that a copy sent, by order id. */
export async function copiesOfOrders(
  database: CustomShellDb,
  userId: string,
  walletId: string,
  orderIds: readonly string[]
): Promise<Map<string, CopiedOrder>> {
  if (orderIds.length === 0) return new Map()
  const rows = await database
    .select({
      orderId: tradeCopyOrders.orderId,
      copyId: tradeCopyOrders.copyId,
      part: tradeCopyOrders.part,
      practiceBell: tradeCopies.practiceBell,
      address: tradeCopies.traderAddress,
      name: tradeTraderListings.name,
    })
    .from(tradeCopyOrders)
    .innerJoin(tradeCopies, eq(tradeCopies.id, tradeCopyOrders.copyId))
    .leftJoin(tradeTraderListings, eq(tradeTraderListings.address, tradeCopies.traderAddress))
    .where(
      and(
        eq(tradeCopyOrders.userId, userId),
        eq(tradeCopyOrders.walletId, walletId),
        inArray(tradeCopyOrders.orderId, [...orderIds])
      )
    )
  return new Map(
    rows.flatMap(({ orderId, address, name, ...order }) =>
      address ? [[orderId, { ...order, trader: traderName({ address, name }) }] as const] : []
    )
  )
}

/** One fill as both lanes write it. */
export type LedgerFill = {
  fillId: string
  orderId: string | null
  marketKey: string
  side: TradeSide
  px: number
  sz: number
  closedPnl: number
  fee: number
  at: number
}

/**
 * Writes a row for every fill here that a copy's order made. Fills of the
 * copier's own orders are left alone. Safe to repeat: a fill already written
 * changes nothing. The trader's time and price are kept on the row, which is
 * what Copy trade measures a copy's speed by.
 */
export async function recordCopiedFills(
  database: CustomShellDb,
  userId: string,
  wallet: Pick<TradeWallet, "id" | "kind" | "protocol">,
  fills: readonly LedgerFill[]
): Promise<void> {
  const orderIds = [
    ...new Set(
      fills.flatMap((fill) => (fill.orderId ? [fill.orderId] : []))
    ),
  ]
  if (orderIds.length === 0) return
  const orders = await database
    .select({
      orderId: tradeCopyOrders.orderId,
      copyId: tradeCopyOrders.copyId,
      traderAddress: tradeCopies.traderAddress,
      traderAt: tradeCopyOrders.traderAt,
      traderPx: tradeCopyOrders.traderPx,
    })
    .from(tradeCopyOrders)
    .innerJoin(tradeCopies, eq(tradeCopies.id, tradeCopyOrders.copyId))
    .where(
      and(
        eq(tradeCopyOrders.userId, userId),
        eq(tradeCopyOrders.walletId, wallet.id),
        inArray(tradeCopyOrders.orderId, orderIds)
      )
    )
  if (orders.length === 0) return
  const byOrder = new Map(orders.map((row) => [row.orderId, row]))
  const real = wallet.kind === "live"
  const rows = fills.flatMap((fill) => {
    const order = fill.orderId ? byOrder.get(fill.orderId) : undefined
    if (!order) return []
    return [
      {
        copierUserId: userId,
        walletId: wallet.id,
        fillId: fill.fillId,
        copyId: order.copyId,
        traderAddress: order.traderAddress,
        protocol: wallet.protocol,
        real,
        marketKey: fill.marketKey,
        side: fill.side,
        notionalUsd: Math.abs(fill.px * fill.sz),
        px: fill.px,
        sz: fill.sz,
        traderAt: order.traderAt,
        traderPx: order.traderPx,
        closedPnl: fill.closedPnl,
        exchangeFee: fill.fee,
        at: fill.at,
      },
    ]
  })
  if (rows.length === 0) return
  await database.insert(tradeCopyFills).values(rows).onConflictDoNothing()
}

/**
 * A fill the exchange made by itself belongs to no order: it closed a position
 * by force, or it settled a stock's market for a split. Where every coin of the
 * position was a copy's, that is the copy's sale, or its result and its loss
 * limit would never hear of it.
 */
async function claimForcedCloses(
  userId: string,
  wallet: TradeWallet,
  fresh: readonly WalletOrderFill[]
): Promise<void> {
  const forced = fresh.filter((fill) => fill.liquidation || fill.dir === "Settlement")
  if (forced.length === 0) return
  const legs = await db
    .select({ copyId: tradeCopyLegs.copyId, marketKey: tradeCopyLegs.marketKey })
    .from(tradeCopyLegs)
    .innerJoin(tradeCopies, eq(tradeCopies.id, tradeCopyLegs.copyId))
    .where(
      and(
        eq(tradeCopies.copierUserId, userId),
        eq(tradeCopies.copierWalletId, wallet.id),
        eq(tradeCopyLegs.waiting, false)
      )
    )
  for (const leg of legs) {
    const marketId = parseMarketKey(leg.marketKey)?.marketId
    const its = forced.filter((fill) => fill.marketId === marketId)
    if (its.length === 0) continue
    const since = Math.min(...its.map((fill) => fill.at))
    const before = ((await readLegFills(leg)).get(legKey(leg)) ?? []).filter((fill) => fill.at < since)
    const held = before.reduce((sum, fill) => sum + (fill.side === "buy" ? fill.sz : -fill.sz), 0)
    const { coins } = coinsOfCopy(before, held)
    if (coins === 0 || Math.abs(held) - coins > 1e-9 * Math.abs(held)) continue
    await recordCopyOrders(db, {
      userId,
      wallet,
      copyId: leg.copyId,
      marketKey: leg.marketKey,
      orderIds: [...new Set(its.map((fill) => fill.orderId))],
    })
  }
}

/**
 * Fresh fills of a real wallet, off the fills sweep: the ones a copy's order
 * made get their row. Never throws, because the fills themselves are saved.
 */
export async function recordFreshCopiedFills(
  userId: string,
  wallet: TradeWallet,
  fresh: readonly WalletOrderFill[]
): Promise<void> {
  try {
    await recordCopiedFills(
      db,
      userId,
      wallet,
      fresh.map((fill) => ({
        ...fill,
        marketKey: marketKeyOf({
          protocol: wallet.protocol,
          network: wallet.network,
          marketId: fill.marketId,
        }),
      }))
    )
    // After those, because what the copy held is counted from its own rows.
    await claimForcedCloses(userId, wallet, fresh)
  } catch (error) {
    recordEngineError("copy-ledger", "Recording copied fills failed", error)
  }
}

/**
 * Writes down that a copy sent these orders, then catches any of their fills
 * that were already recorded. A real order can fill and be pushed back before
 * its id is written here, and that fill must still get its row. Answers whether
 * there were any, because their bell rang without the trader's name.
 */
export async function recordCopyOrders(
  database: CustomShellDb,
  input: CopyOrderOwner & {
    userId: string
    wallet: Pick<TradeWallet, "id" | "kind" | "protocol">
    marketKey: string
    orderIds: readonly string[]
  }
): Promise<boolean> {
  if (input.orderIds.length === 0) return false
  await database
    .insert(tradeCopyOrders)
    .values(
      input.orderIds.map((orderId) => ({
        userId: input.userId,
        walletId: input.wallet.id,
        orderId,
        copyId: input.copyId,
        marketKey: input.marketKey,
        traderAt: input.traderTrade?.at ?? null,
        traderPx: input.traderTrade?.px ?? null,
        part: input.part ?? null,
      }))
    )
    .onConflictDoNothing()
  if (input.wallet.kind !== "live") return false
  const early = await database
    .select()
    .from(tradeLiveFills)
    .where(
      and(
        eq(tradeLiveFills.userId, input.userId),
        eq(tradeLiveFills.walletId, input.wallet.id),
        inArray(tradeLiveFills.orderId, [...input.orderIds])
      )
    )
  await recordCopiedFills(
    database,
    input.userId,
    input.wallet,
    early.map((row) => ({ ...row, at: Number(row.at) }))
  )
  return early.length > 0
}

/**
 * The same, off the trading path. A missed row costs one fill its place in
 * the copy's result; a throw here would cost an order the exchange already accepted.
 */
export async function rememberCopyOrders(
  input: Parameters<typeof recordCopyOrders>[1]
): Promise<boolean> {
  try {
    return await recordCopyOrders(db, input)
  } catch (error) {
    recordEngineError("copy-ledger", "trade_copy_orders write failed", error)
    return false
  }
}

/**
 * Puts "Copied from" and the trader's Hyperliquid name, or shortened address,
 * on every Journal trade a copy made any part of.
 */
export async function stampCopiedTrades(
  userId: string,
  walletIds: readonly string[],
  trades: LiveTrade[]
): Promise<void> {
  const fillIds = trades.flatMap((trade) =>
    trade.fills.map((fill) => fill.fillId)
  )
  if (fillIds.length === 0 || walletIds.length === 0) return
  const rows = await db
    .select({
      fillId: tradeCopyFills.fillId,
      walletId: tradeCopyFills.walletId,
      address: tradeCopyFills.traderAddress,
      name: tradeTraderListings.name,
    })
    .from(tradeCopyFills)
    .leftJoin(
      tradeTraderListings,
      eq(tradeTraderListings.address, tradeCopyFills.traderAddress)
    )
    .where(
      and(
        eq(tradeCopyFills.copierUserId, userId),
        inArray(tradeCopyFills.walletId, [...walletIds]),
        inArray(tradeCopyFills.fillId, fillIds)
      )
    )
  if (rows.length === 0) return
  const copiedBy = new Map(
    rows.map((row) => [`${row.walletId} ${row.fillId}`, row])
  )
  for (const trade of trades) {
    const from = trade.fills
      .map((fill) => copiedBy.get(`${trade.walletId} ${fill.fillId}`))
      .find((one) => one !== undefined)
    if (!from?.address) continue
    trade.copiedFrom = traderName({ address: from.address, name: from.name })
    trade.copiedAddress = from.address
  }
}

/**
 * A copy that did not happen, written to the copier's Journal with the reason.
 * The copy row says whose Journal and which wallet. Never throws: a lost note
 * is a missing sentence, and the thing calling this is usually halfway
 * through a trading pass.
 */
export async function writeCopyNote(input: {
  copyId: string
  marketKey: string
  note: string
}): Promise<void> {
  try {
    const [copy] = await db
      .select({
        copierUserId: tradeCopies.copierUserId,
        walletId: tradeCopies.copierWalletId,
        traderAddress: tradeCopies.traderAddress,
      })
      .from(tradeCopies)
      .where(eq(tradeCopies.id, input.copyId))
    if (!copy) return
    await db.insert(tradeCopyNotes).values({
      userId: copy.copierUserId,
      walletId: copy.walletId,
      id: randomUUID(),
      copyId: input.copyId,
      marketKey: input.marketKey,
      traderHandle: copy.traderAddress ? shortAddress(copy.traderAddress) : "",
      note: input.note,
    })
    // The Journal re-reads when a wallet's history version moves.
    await bumpTradeHistory(db, copy.copierUserId, [copy.walletId])
  } catch (error) {
    recordEngineError("copy-ledger", "trade_copy_notes write failed", error)
  }
}

const NOTES_SHOWN = 200

/** Skipped copies on these wallets, newest first. */
export async function loadCopyNotes(
  userId: string,
  walletIds: readonly string[]
): Promise<CopyNote[]> {
  if (walletIds.length === 0) return []
  const rows = await db
    .select({ note: tradeCopyNotes, traderAddress: tradeCopies.traderAddress })
    .from(tradeCopyNotes)
    .leftJoin(tradeCopies, eq(tradeCopies.id, tradeCopyNotes.copyId))
    .where(
      and(
        eq(tradeCopyNotes.userId, userId),
        inArray(tradeCopyNotes.walletId, [...walletIds]),
        isNull(tradeCopyNotes.hiddenAt)
      )
    )
    .orderBy(desc(tradeCopyNotes.createdAt))
    .limit(NOTES_SHOWN)
  return rows.map(({ note: row, traderAddress }) => ({
    id: row.id,
    walletId: row.walletId,
    marketKey: row.marketKey,
    traderHandle: row.traderHandle,
    traderAddress,
    note: row.note,
    at: row.createdAt.getTime(),
  }))
}

/** Takes skipped-copy rows off the Journal. Copy trade still counts them. */
export async function hideCopyNotes(
  userId: string,
  ids: readonly string[]
): Promise<void> {
  if (ids.length === 0) return
  await db
    .update(tradeCopyNotes)
    .set({ hiddenAt: new Date() })
    .where(and(eq(tradeCopyNotes.userId, userId), inArray(tradeCopyNotes.id, [...ids])))
}
