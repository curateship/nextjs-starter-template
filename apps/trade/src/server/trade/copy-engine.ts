import { randomUUID } from "node:crypto"

import { and, eq, gt, gte, inArray, isNotNull, ne, sql, type SQL } from "drizzle-orm"

import { coinsOfCopy } from "@/lib/copy-trade/copies"
import { copyHref } from "@/lib/copy-trade/copy-trade-search"
import { traderName } from "@/lib/copy-trade/trader-names"
import { marketSymbol, parseMarketKey } from "@/lib/protocols/contracts"
import {
  COPY_MAX_LATE_MS,
  COPY_MAX_SHARE_OF_DAILY_VOLUME,
  COPY_MIN_DAILY_VOLUME_USD,
  copyPauseWords,
  copySkipWords,
  decideCopy,
  REAL_MONEY_COPY_PROTOCOLS,
  skipByChoice,
  type CopyPauseReason,
  type CopySkip,
  type TraderMove,
} from "@/lib/trade/copy/copy-rules"
import { floorSize } from "@/lib/trade/dca"
import { checkOrderMinimum, orderMinimumRefusal } from "@/lib/trade/market-info"
import type { TradeSide } from "@/lib/trade/paper"
import type { WatchPlan } from "@/lib/trade/watch-order"
import type { TradeWallet } from "@/lib/trade/wallets"
import { getProtocol } from "@/server/protocols/registry"
import { db, hasWalletPlanWrite, withWalletPlanWrite } from "@/server/trade/db"
import { realMoneyCopying, writeCopyNote } from "@/server/trade/copy-ledger"
import { loadCopyDefaults } from "@/server/trade/copy-trade/settings"
import { recordEngineError } from "@/server/trade/engine-errors"
import { userMarketRules } from "@/server/trade/leverage-ceilings"
import { liveHeldPositions } from "@/server/trade/live-orders"
import { writeTradeNotice } from "@/server/trade/notices"
import { settleWallet } from "@/server/trade/paper"
import { openPartClose } from "@/server/trade/part-close"
import {
  tradeCopies,
  tradeCopyFills,
  tradeCopyLegs,
  tradeCopyNotes,
  tradeLiveFills,
  tradePaperJournal,
  tradeSmartLadders,
  tradeTraderListings,
  tradeWallets,
} from "@/server/trade/schema"
import { findWallet } from "@/server/trade/wallets"

/**
 * Copying, as it happens: a trader on Hyperliquid trades, and every copy of
 * that wallet acts on it. `copy-trade/hear.ts` hears the trade.
 *
 * ## What a copy does with it
 *
 * `decideCopy` says what the trade means for the copy: open, add, take a
 * share off, or nothing. Opening puts the copier's dollars per trade in with
 * a limit order that follows the price the way a part close does, and gives
 * up past the copier's price allowance. Taking a share off is a part close of
 * the same share. Nothing here sends anything to an exchange: it writes the
 * same smart-order row a click does, and the engine places it.
 *
 * ## What it never does
 *
 * It never uses a market order, never touches a stop the copier set, never
 * sells coins the copier bought, and a pause never closes anything.
 *
 * ## Who acts
 *
 * Only the trading engine. The website writes down that a copy was paused,
 * resumed or stopped, and the engine's next look does the rest, so the two
 * never both sell for one trade.
 *
 * ## Copies of a member
 *
 * Trade members could copy each other until 31 Dec 2026. Migration 0271
 * stopped every such copy, and only its rows are left, with a member in
 * `trader_user_id` and no `trader_address`.
 */

export type CopyRow = typeof tradeCopies.$inferSelect

const DUST = 1e-9
const DAY_MS = 86_400_000
/** A real fill is usually written down in a second, and in two minutes at worst. */
const FILLS_LATE_MS = 5 * 60_000

/**
 * What a copier's wallet does is worked one trade at a time in this process,
 * so two arriving together cannot both read a copy's leg and both act on it.
 */
const queues = new Map<string, Promise<void>>()

function queued(key: string, work: () => Promise<void>): Promise<void> {
  const before = queues.get(key) ?? Promise.resolve()
  const next = before.then(work, work).finally(() => {
    if (queues.get(key) === next) queues.delete(key)
  })
  queues.set(key, next)
  return next
}

/**
 * The trader's market as the copier's wallet names it. Always the same
 * exchange, and always the main network: a copy is refused a wallet on a test
 * network, whose prices are not the trader's.
 */
function copierMarketKey(traderMarketKey: string, copy: CopyRow): string {
  return traderMarketKey.replace(/^[^:]+:[^:]+:/, `${copy.protocol}:mainnet:`)
}

/** A copy that broke part way says so in the Journal, like any other skip. */
export async function noteFailedCopy(
  copy: CopyRow,
  trader: string,
  marketKey: string,
  error: unknown
): Promise<void> {
  await writeCopyNote({
    copyId: copy.id,
    marketKey: copierMarketKey(marketKey, copy),
    note: copySkipWords(
      { kind: "failed", detail: plainError(error) },
      trader,
      marketSymbol(marketKey)
    ),
  })
}

function plainError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  const detail = /^[A-Z_]+:(.+)$/s.exec(message)?.[1]
  return detail ?? "the exchange or the engine refused it."
}

/**
 * Pauses copies and tells each copier why. A pause stops new copies and
 * following out alike, and closes nothing: every copied position stays as it
 * is until its copier decides.
 */
async function pauseCopies(
  copies: readonly Pick<CopyRow, "id" | "copierUserId" | "status">[],
  reason: CopyPauseReason,
  /** The name or shortened address of the wallet copied. */
  trader: string
): Promise<void> {
  const active = copies.filter((copy) => copy.status === "active")
  if (active.length === 0) return
  const now = new Date()
  await db
    .update(tradeCopies)
    .set({
      status: "paused",
      pausedReason: reason,
      pausedAt: now,
      updatedAt: now,
    })
    .where(
      and(
        inArray(
          tradeCopies.id,
          active.map((copy) => copy.id)
        ),
        eq(tradeCopies.status, "active")
      )
    )
  for (const copy of active) {
    await writeTradeNotice({
      userId: copy.copierUserId,
      title: `Copying ${trader} paused`,
      body: `${copyPauseWords(reason, trader)} Your copied positions stay open until you close them.`,
      level: "warning",
      href: copyHref(copy.id),
      noticeKey: `copy-paused:${copy.id}:${now.getTime()}`,
    }).catch((error) =>
      recordEngineError("copy-engine", "Copy pause notice failed", error)
    )
  }
}

/**
 * Why this copier's wallet may not trade the copy right now, or null. Checked
 * on every trade, because a key can stop working and an admin can switch
 * real-money copying off between two trades.
 */
export async function whyCopierCannotTrade(
  copy: CopyRow,
  wallet: TradeWallet | null,
  now: number
): Promise<CopyPauseReason | null> {
  if (!wallet || wallet.status !== "active") return "wallet-gone"
  if (wallet.kind === "live") {
    if (
      !(await realMoneyCopying()) ||
      !REAL_MONEY_COPY_PROTOCOLS.includes(wallet.protocol)
    ) {
      return "real-money-off"
    }
    if (
      !wallet.hasKey ||
      (wallet.keyValidUntil !== null && wallet.keyValidUntil < now)
    ) {
      return "key-not-working"
    }
  }
  if (copy.lossLimitUsd !== null) {
    const made = await copyMadeUsd(copy.id)
    if (made <= -copy.lossLimitUsd) return "loss-limit"
  }
  return null
}

/** Pauses every running copy into a real wallet, once real-money copying is off. */
export async function pauseRealCopies(): Promise<void> {
  const rows = await db
    .select({ copy: tradeCopies, name: tradeTraderListings.name })
    .from(tradeCopies)
    .innerJoin(
      tradeWallets,
      and(
        eq(tradeWallets.userId, tradeCopies.copierUserId),
        eq(tradeWallets.id, tradeCopies.copierWalletId)
      )
    )
    .leftJoin(tradeTraderListings, eq(tradeTraderListings.address, tradeCopies.traderAddress))
    .where(
      and(
        eq(tradeCopies.status, "active"),
        isNotNull(tradeCopies.traderAddress),
        eq(tradeWallets.kind, "live")
      )
    )
  for (const { copy, name } of rows) {
    await pauseCopies([copy], "real-money-off", traderName({ address: copy.traderAddress ?? "", name }))
  }
}

/** What a copy's trades have made or lost so far, after every fee. */
async function copyMadeUsd(copyId: string): Promise<number> {
  const [row] = await db
    .select({
      made: sql<number>`coalesce(sum(${tradeCopyFills.closedPnl} - ${tradeCopyFills.exchangeFee} - ${tradeCopyFills.feeUsd}), 0)`,
    })
    .from(tradeCopyFills)
    .where(eq(tradeCopyFills.copyId, copyId))
  return Number(row?.made ?? 0)
}

/** What the copier's wallet holds, market by market, signed coins. */
async function copierPositions(
  userId: string,
  wallet: TradeWallet
): Promise<Map<string, { szi: number; entryPx: number }>> {
  if (wallet.kind === "live") {
    const held = await liveHeldPositions(userId, wallet.id)
    return new Map(
      held.map((one) => [
        one.marketKey,
        { szi: one.held.szi, entryPx: one.held.entryPx },
      ])
    )
  }
  const book = await settleWallet(userId, wallet)
  return new Map(
    [...book.positions].map(([key, position]) => [
      key,
      { szi: position.szi, entryPx: position.entryPx },
    ])
  )
}

/**
 * How much leverage the trader used, or why that is not known: the read
 * failed, or the position was already gone. Null on a sale, which has no use
 * for it.
 */
export type HeardLeverage = number | null | "unknown" | "out"

/** One of the trader's trades, as a copy acts on it. */
export type HeardMove = TraderMove & {
  /** When its first piece filled, and its last. */
  from: number
  at: number
  /**
   * The trader's orders behind it. An order can fill in pieces over minutes,
   * and only its first piece is an add.
   */
  orderKeys: readonly string[]
  /** On a market another group hosts on Hyperliquid, which is never copied. */
  hosted?: boolean
}

type LegRow = typeof tradeCopyLegs.$inferSelect

/** How many of a position's orders are remembered. */
const ORDER_KEYS_KEPT = 200

/**
 * One trade for one copy. Two traders can trade in the same second, and both
 * copies would read the wallet before either had bought, so everything a
 * copier's wallet does is done one after the other.
 */
export async function actOnMove(
  copy: CopyRow,
  trader: string,
  traderMarketKey: string,
  move: HeardMove,
  traderLeverage: HeardLeverage
): Promise<void> {
  await queued(`copier ${copy.copierUserId} ${copy.copierWalletId}`, () =>
    actOnOneMove(copy, trader, traderMarketKey, move, traderLeverage)
  )
}

async function actOnOneMove(
  heard: CopyRow,
  trader: string,
  traderMarketKey: string,
  move: HeardMove,
  traderLeverage: HeardLeverage
): Promise<void> {
  // Read again, because it may have been stopped while it stood in line.
  const [copy] = await db
    .select()
    .from(tradeCopies)
    .where(and(eq(tradeCopies.id, heard.id), eq(tradeCopies.status, "active")))
  if (!copy || (copy.heardFrom !== null && move.at <= copy.heardFrom)) return
  const now = Date.now()
  const marketKey = copierMarketKey(traderMarketKey, copy)
  const coin = marketSymbol(marketKey)
  const note = (skip: CopySkip) =>
    writeCopyNote({
      copyId: copy.id,
      marketKey,
      note: copySkipWords(skip, trader, coin),
    })

  const wallet = await findWallet(copy.copierUserId, copy.copierWalletId)
  const stop = await whyCopierCannotTrade(copy, wallet, now)
  if (stop) {
    await pauseCopies([copy], stop, trader)
    return
  }
  if (!wallet) return

  if (move.hosted) {
    const skip: CopySkip = { kind: "hosted-market" }
    if (
      move.heldBefore === 0 &&
      !(await saidToday(copy.id, marketKey, copySkipWords(skip, trader, coin), now))
    ) {
      await note(skip)
    }
    return
  }

  const legRow = await legOf(copy.id, marketKey)
  // A leg of nothing is a trade the trader has left and the copy is still
  // getting out of. See `finishLeaving`.
  const leaving = legRow !== null && Math.abs(legRow.traderSz) <= DUST
  const decision = decideCopy(
    legRow && !leaving
      ? { traderSz: legRow.traderSz, waiting: legRow.waiting }
      : null,
    move
  )
  if (decision.kind === "ignore") return
  if (decision.kind === "skip") {
    const skip: CopySkip = { kind: decision.reason }
    // One order can come in many pieces, and each would say it again.
    if (!(await saidToday(copy.id, marketKey, copySkipWords(skip, trader, coin), now))) {
      await note(skip)
    }
    return
  }

  const positions = await copierPositions(copy.copierUserId, wallet)
  const szi = positions.get(marketKey)?.szi ?? 0
  const { holds, settled } = await copyHolds(copy, wallet, legRow, szi)
  const traderTrade = { at: move.at, px: move.px }

  if (decision.kind === "reduce") {
    if (!legRow) return
    await followOut(copy, trader, wallet, {
      legRow,
      traderSz: decision.leg?.traderSz ?? null,
      before: move.heldBefore ?? null,
      szi,
      holds,
      settled,
      lastMoveAt: move.at,
      traderTrade,
    })
    if (decision.turned) await note({ kind: "turned" })
    return
  }

  // ----- Opening or adding ----------------------------------------------

  const orderKeys = [
    ...new Set([
      ...(decision.adding || legRow?.waiting ? (legRow?.orderKeys ?? []) : []),
      ...move.orderKeys,
    ]),
  ].slice(-ORDER_KEYS_KEPT)
  const followed = {
    traderSz: decision.leg.traderSz,
    waiting: false,
    orderKeys,
    lastMoveAt: move.at,
    ...(legRow ? owedAfterAdd(legRow, decision.leg.traderSz) : {}),
  }

  // The rest of an order the copy has already answered. The trader's size is
  // followed, and the copier does not pay for the same order twice.
  if (
    decision.adding &&
    move.orderKeys.length > 0 &&
    move.orderKeys.every((key) => legRow?.orderKeys.includes(key))
  ) {
    await saveLeg(copy.id, marketKey, followed)
    return
  }

  // The trader's position is followed from here whether or not this copy
  // buys, so a later sale is measured against the right size. A position the
  // copy never bought into is let go.
  const skipOpen = async (skip: CopySkip) => {
    if (decision.adding) await saveLeg(copy.id, marketKey, followed)
    else if (legRow?.waiting) await dropLeg(copy.id, marketKey)
    await note(skip)
  }

  // By its first piece: after a gap an old open and a new add read as one move.
  if (now - move.from > COPY_MAX_LATE_MS) {
    await skipOpen({
      kind: "late",
      minutes: Math.round((now - move.from) / 60_000),
    })
    return
  }
  // Two orders of one copy on a coin each count the position's change as their
  // own doing, so a buy beside a sale would make that sale sell too much. One
  // being called off is still an order: it can fill before it is taken back.
  if (decision.adding) {
    const why =
      (await workingEntries(copy.id, marketKey)).length > 0
        ? "still-opening"
        : (await workingSale(copy.id, marketKey))
          ? "still-selling"
          : holds <= DUST
            ? "copier-closed"
            : null
    if (why) {
      await skipOpen({ kind: why })
      return
    }
  }
  if (!decision.adding && (await workingOrders(copy.id, marketKey))) {
    if (leaving) await note({ kind: "still-closing" })
    else await skipOpen({ kind: "still-closing" })
    return
  }
  // A copy never mixes with a position, or a working order, of the copier's
  // own. Its own rows carry its id; anything else on the coin is theirs.
  if (!decision.adding && (Math.abs(szi) > DUST || (await ownOrdersOn(copy, marketKey)))) {
    if (leaving) {
      await note({ kind: "still-closing" })
      return
    }
    const other = await otherCopyOn(copy, marketKey)
    await skipOpen(
      other ? { kind: "other-copy", otherTrader: other } : { kind: "own-position" }
    )
    return
  }
  const ref = parseMarketKey(marketKey)
  if (!ref) return
  const marketId = ref.marketId
  const choice = skipByChoice(copy, {
    marketId,
    direction: decision.leg.traderSz > 0 ? "long" : "short",
    traderUsd: Math.abs(decision.leg.traderSz) * move.px,
  })
  if (choice?.kind === "small-trade" && !decision.adding) {
    // Not enough yet. The trader may still add up to it, so the position is
    // remembered with nothing bought, and said once.
    await saveLeg(copy.id, marketKey, { ...followed, waiting: true })
    if (!legRow?.waiting) await note(choice)
    return
  }
  // An add is part of a trade the copy is already in, whatever its size.
  if (choice && choice.kind !== "small-trade") {
    await skipOpen(choice)
    return
  }
  const rules = await userMarketRules(
    copy.copierUserId,
    wallet.protocol,
    wallet.network,
    marketId
  )
  const volumeUsd = rules?.volume24hUsd ?? 0
  if (volumeUsd < COPY_MIN_DAILY_VOLUME_USD) {
    await skipOpen({ kind: "thin-market", volumeUsd })
    return
  }
  const copiedUsd = await copiedTodayUsd(marketKey, now)
  if (
    copiedUsd + copy.dollarsPerTrade >
    volumeUsd * COPY_MAX_SHARE_OF_DAILY_VOLUME
  ) {
    await skipOpen({ kind: "market-share", copiedUsd, volumeUsd })
    return
  }
  if (typeof traderLeverage !== "number") {
    await skipOpen({
      kind: traderLeverage === "out" ? "trader-out" : "leverage-unknown",
    })
    return
  }
  const leverage = Math.max(1, Math.round(traderLeverage))
  if (leverage > copy.maxLeverage) {
    await skipOpen({
      kind: "leverage",
      traderLeverage: leverage,
      maxLeverage: copy.maxLeverage,
    })
    return
  }
  const protocol = getProtocol(wallet.protocol)
  const mark = (await protocol.markets.prices(wallet.network, [marketId])).get(
    marketId
  )
  if (mark === undefined || !(mark > 0) || !rules) {
    await skipOpen({ kind: "no-price" })
    return
  }
  const moved =
    decision.side === "buy"
      ? mark > move.px * (1 + copy.priceAllowance)
      : mark < move.px * (1 - copy.priceAllowance)
  if (moved) {
    await skipOpen({
      kind: "price-moved",
      traderPx: move.px,
      nowPx: mark,
      allowance: copy.priceAllowance,
    })
    return
  }
  const wouldBeUsd =
    (await copiedOpenUsd(copy, positions, { marketKey, mark })) +
    copy.dollarsPerTrade
  if (wouldBeUsd > copy.maxOpenUsd + 1e-9) {
    await skipOpen({ kind: "cap", wouldBeUsd, maxOpenUsd: copy.maxOpenUsd })
    return
  }
  const minimum = checkOrderMinimum(
    {
      sizeDecimals: rules.sizeDecimals,
      minOrderValueUsd: rules.minOrderValueUsd ?? null,
      minOrderSize: rules.minOrderSize ?? null,
    },
    mark,
    copy.dollarsPerTrade / mark
  )
  if (minimum.tooSmall) {
    await skipOpen({
      kind: "too-small",
      detail: orderMinimumRefusal(protocol.label, minimum),
    })
    return
  }

  // The budget covers every wallet of the copier, and each wallet has a line of
  // its own, so counting it and buying are one step for all of them.
  await queued(`budget ${copy.copierUserId}`, async () => {
    const budget = await overBudget(copy, wallet, positions, { marketKey, mark })
    if (budget) {
      await skipOpen(budget)
      return
    }
    await openCopyEntry(copy, wallet, {
      marketKey,
      side: decision.side,
      sz: minimum.size,
      leverage: Math.min(leverage, rules.maxLeverage ?? leverage),
      maxLeverage: rules.maxLeverage ?? 1,
      traderPx: move.px,
      heldAtStart: Math.abs(szi),
      rules,
      traderTrade,
      leg: decision.adding ? followed : { ...followed, openedAt: now },
    })
  })
}

/** A sale still owed stays owed after the trader adds, as the same share. */
function owedAfterAdd(leg: LegRow, traderSz: number): Pick<LegToSave, "owedFrom" | "owedWaits"> {
  if (!leg.owedFrom || Math.abs(leg.traderSz) <= DUST) return {}
  return { owedFrom: leg.owedFrom * Math.abs(traderSz / leg.traderSz), owedWaits: true }
}

/**
 * How many of the coins a wallet holds are this copy's own. The copier can
 * hold the same coin, from before the copy's order filled or after they closed
 * it, and those are never the copy's to sell. Not `settled` means a fill is
 * still to be written down, and the copy may hold more than this says.
 */
async function copyHolds(
  copy: CopyRow,
  wallet: TradeWallet,
  leg: LegRow | null,
  szi: number
): Promise<{ holds: number; settled: boolean }> {
  if (!leg || leg.waiting) return { holds: 0, settled: true }
  const since = leg.openedAt ?? 0
  const own = await db
    .select({
      id: tradeCopyFills.fillId,
      side: tradeCopyFills.side,
      sz: tradeCopyFills.sz,
      at: tradeCopyFills.at,
    })
    .from(tradeCopyFills)
    .where(
      and(
        eq(tradeCopyFills.copyId, copy.id),
        eq(tradeCopyFills.marketKey, leg.marketKey),
        gte(tradeCopyFills.at, since)
      )
    )
  const all =
    wallet.kind === "live"
      ? await db
          .select({
            id: tradeLiveFills.fillId,
            side: tradeLiveFills.side,
            sz: tradeLiveFills.sz,
            at: tradeLiveFills.at,
          })
          .from(tradeLiveFills)
          .where(
            and(
              eq(tradeLiveFills.userId, copy.copierUserId),
              eq(tradeLiveFills.walletId, wallet.id),
              eq(tradeLiveFills.marketKey, leg.marketKey),
              gte(tradeLiveFills.at, since)
            )
          )
      : (
          await db
            .select({
              id: tradePaperJournal.id,
              side: tradePaperJournal.side,
              sz: tradePaperJournal.sz,
              at: tradePaperJournal.fillTime,
            })
            .from(tradePaperJournal)
            .where(
              and(
                eq(tradePaperJournal.userId, copy.copierUserId),
                eq(tradePaperJournal.walletId, wallet.id),
                eq(tradePaperJournal.marketKey, leg.marketKey),
                gte(tradePaperJournal.fillTime, new Date(since))
              )
            )
        ).map((fill) => ({ ...fill, at: fill.at.getTime() }))
  const ids = new Set(own.map((fill) => fill.id))
  const { coins, settled } = coinsOfCopy(
    [
      ...own.map((fill) => ({ ...fill, sz: fill.sz ?? 0, byCopy: true })),
      ...all.filter((fill) => !ids.has(fill.id)).map((fill) => ({ ...fill, byCopy: false })),
    ],
    szi
  )
  return { holds: coins, settled }
}

/**
 * The trader took some or all of a position off, and the copy does the same
 * to the coins it holds. `traderSz` is what they hold now, or null when they
 * are out.
 *
 * **A copy can owe part of a sale.** A trader who sells over an
 * hour with a TWAP sells a sixtieth at a time, and a sixtieth of a $200 copy is
 * $3.33, less than the exchange takes. So the share is counted from what the
 * trader held when the copy last sold, and it adds up until it is an order. It
 * also waits while another order of the copy is working, because each one knows
 * how much it did by how far the position moved, and two at once would each
 * take the other's for its own. And it waits for a fill that is not written down
 * yet, or a copy that has just bought would count as holding nothing.
 * `sellWhatIsOwed` finishes those.
 */
async function followOut(
  copy: CopyRow,
  trader: string,
  wallet: TradeWallet,
  input: {
    legRow: LegRow
    traderSz: number | null
    /** What the trader held before, where the exchange said so. */
    before: number | null
    /** What the wallet holds, and how much of it is the copy's. */
    szi: number
    holds: number
    settled: boolean
    lastMoveAt: number | null
    traderTrade: WatchPlan["traderTrade"]
  }
): Promise<void> {
  const { legRow, traderSz, holds, settled, lastMoveAt } = input
  const { marketKey } = legRow
  const coin = marketSymbol(marketKey)
  // Anything of this copy still trying to buy on the coin stops first, or
  // it would keep buying into a position the trader has left.
  await stopCopyEntries(copy, marketKey)
  if (legRow.waiting && traderSz === null) {
    await dropLeg(copy.id, marketKey)
    return
  }
  // A copy whose trader is out keeps a leg of nothing until its own coins are
  // gone, because an order already sent can still fill behind the close.
  const leg = {
    traderSz: traderSz ?? 0,
    waiting: legRow.waiting,
    orderKeys: traderSz === null ? [] : legRow.orderKeys,
    lastMoveAt,
  }
  // All of the position goes at once, whatever else is working on it.
  const everything = traderSz === null && holds >= Math.abs(input.szi) - DUST
  const waits = !everything && (!settled || (await workingOrders(copy.id, marketKey)))
  // Also with nothing held yet, because a buy just called off can still fill.
  const owedFrom =
    traderSz !== null && (holds > DUST || waits)
      ? Math.max(
          Math.abs(legRow.owedFrom ?? legRow.traderSz),
          Math.abs(input.before ?? 0)
        )
      : null
  const share = owedFrom ? 1 - Math.abs(traderSz ?? 0) / owedFrom : 1
  const saved = await saveLeg(
    copy.id,
    marketKey,
    owedFrom && waits ? { ...leg, owedFrom, owedWaits: true } : leg
  )
  if (!saved || holds <= DUST || waits || share <= 1e-9) return
  try {
    await openPartClose(copy.copierUserId, wallet, {
      marketKey,
      size: everything
        ? { unit: "all" }
        : { unit: "coins", amount: holds * share },
      how: "limit",
      copyId: copy.id,
      traderTrade: input.traderTrade,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : ""
    if (message === "PART_CLOSE_POSITION_GONE") return
    const tooSmall = /^PART_CLOSE_TOO_SMALL:(.+)$/s.exec(message)?.[1]
    if (tooSmall) {
      // The whole of it being too small is `finishLeaving`'s to say.
      if (!owedFrom) return
      await saveLeg(copy.id, marketKey, { ...leg, owedFrom })
      const note = `${trader} is getting out of ${coin} in pieces too small for your copy to follow one by one. Your copy does the same once they add up to an order.`
      if (!(await saidToday(copy.id, marketKey, note, Date.now()))) {
        await writeCopyNote({ copyId: copy.id, marketKey, note })
      }
      return
    }
    // A price that could not be read, say. The trade is claimed, so nothing
    // would come back for it unless it stays owed.
    if (owedFrom) {
      await saveLeg(copy.id, marketKey, { ...leg, owedFrom, owedWaits: true })
    }
    throw error
  }
}

/**
 * Puts a copy back in step with what its trader holds now. Needed when trades
 * were not acted on: the copy was paused, a step failed, or the engine stopped
 * between hearing a trade and acting on it. It only ever takes off, never opens
 * or adds.
 */
export async function squareCopy(
  copy: CopyRow,
  trader: string,
  held: ReadonlyMap<string, number>,
  at: number
): Promise<void> {
  await queued(`copier ${copy.copierUserId} ${copy.copierWalletId}`, async () => {
    const wallet = await findWallet(copy.copierUserId, copy.copierWalletId)
    if (!wallet || (await whyCopierCannotTrade(copy, wallet, Date.now()))) return
    const legs = await db
      .select()
      .from(tradeCopyLegs)
      .where(eq(tradeCopyLegs.copyId, copy.id))
    const behind = legs.flatMap((leg) => {
      if (Math.abs(leg.traderSz) <= DUST) return []
      const now = held.get(leg.marketKey) ?? 0
      const sameSide = Math.sign(now) === Math.sign(leg.traderSz)
      const left = sameSide ? Math.abs(now / leg.traderSz) : 0
      return Math.abs(left - 1) <= 1e-6 ? [] : [{ leg, now, left }]
    })
    if (behind.length === 0) return
    const positions = await copierPositions(copy.copierUserId, wallet)
    for (const { leg, now, left } of behind) {
      if (left > 1) {
        const { waiting, orderKeys } = leg
        await saveLeg(copy.id, leg.marketKey, {
          traderSz: now,
          waiting,
          orderKeys,
          lastMoveAt: at,
          ...owedAfterAdd(leg, now),
        })
        continue
      }
      const szi = positions.get(leg.marketKey)?.szi ?? 0
      await followOut(copy, trader, wallet, {
        legRow: leg,
        traderSz: left === 0 ? null : now,
        before: leg.traderSz,
        szi,
        ...(await copyHolds(copy, wallet, leg, szi)),
        lastMoveAt: at,
        traderTrade: { at, px: null },
      })
    }
  })
}

/**
 * Finishes trades whose trader is out, and closes what a stopped copy was
 * asked to close. `stopCopying` leaves both the same way, as a leg of nothing.
 *
 * A buying order is called off the moment the trader sells, but one already at
 * the exchange can fill in the second before it is taken back. Those coins
 * would sit there with nobody following them. So a trade is only forgotten
 * once the wallet holds none of the copy's coins, and a step that failed is
 * tried again on the next pass.
 */
export async function finishLeaving(now = Date.now()): Promise<void> {
  const rows = await db
    .select({ copy: tradeCopies, leg: tradeCopyLegs })
    .from(tradeCopyLegs)
    .innerJoin(tradeCopies, eq(tradeCopies.id, tradeCopyLegs.copyId))
    .where(
      and(
        isNotNull(tradeCopies.traderAddress),
        ne(tradeCopies.status, "paused"),
        sql`abs(${tradeCopyLegs.traderSz}) <= ${DUST}`
      )
    )
  for (const { copy, leg } of rows) {
    await queued(`copier ${copy.copierUserId} ${copy.copierWalletId}`, async () => {
      const fresh = await legOf(copy.id, leg.marketKey)
      if (!fresh || Math.abs(fresh.traderSz) > DUST) return
      if (await workingOrders(copy.id, leg.marketKey)) return
      const wallet = await findWallet(copy.copierUserId, copy.copierWalletId)
      if (!wallet) return
      const szi =
        (await copierPositions(copy.copierUserId, wallet)).get(leg.marketKey)
          ?.szi ?? 0
      const { holds, settled } = await copyHolds(copy, wallet, fresh, szi)
      if (holds <= DUST) {
        if (settled || Math.abs(szi) <= DUST || stoppedWaiting(fresh, now)) {
          await dropLeg(copy.id, leg.marketKey)
        }
        return
      }
      try {
        await openPartClose(copy.copierUserId, wallet, {
          marketKey: leg.marketKey,
          size: { unit: "coins", amount: holds },
          how: "limit",
          copyId: copy.id,
          traderTrade: { at: now, px: null },
        })
      } catch (error) {
        const message = error instanceof Error ? error.message : ""
        const tooSmall = /^PART_CLOSE_TOO_SMALL:(.+)$/s.exec(message)?.[1]
        if (message !== "PART_CLOSE_POSITION_GONE" && !tooSmall) throw error
        await dropLeg(copy.id, leg.marketKey)
        if (tooSmall) {
          await writeCopyNote({
            copyId: copy.id,
            marketKey: leg.marketKey,
            note: `A last piece of ${marketSymbol(leg.marketKey)} is too small to sell, so it stays in your wallet. ${tooSmall}`,
          })
        }
      }
    }).catch((error) =>
      recordEngineError(
        "copy-engine",
        `Finishing copy ${copy.id} on ${leg.marketKey} failed`,
        error
      )
    )
  }
}

/**
 * Calls off the buying of every copy that is no longer running. A copy can be
 * paused or stopped from the website, or by the engine, at any moment of an
 * order's life, so it is looked at on every pass and not where it happens.
 */
export async function callOffIdleEntries(): Promise<void> {
  const rows = await db
    .select({ copy: tradeCopies, marketKey: tradeSmartLadders.marketKey })
    .from(tradeSmartLadders)
    .innerJoin(tradeCopies, sql`${tradeCopies.id} = ${tradeSmartLadders.plan}->>'copyId'`)
    .where(and(canStillBuy, notCalledOff, ne(tradeCopies.status, "active")))
  for (const { copy, marketKey } of rows) {
    await stopCopyEntries(copy, marketKey).catch((error) =>
      recordEngineError("copy-engine", `Calling off copy ${copy.id} on ${marketKey} failed`, error)
    )
  }
}

/** Coins no fill has explained for this long are taken for the copier's own. */
const stoppedWaiting = (leg: LegRow, now: number) =>
  now - leg.updatedAt.getTime() > FILLS_LATE_MS

/** Sells what `followOut` left owed, once the sale it waited for is done. */
export async function sellWhatIsOwed(now = Date.now()): Promise<void> {
  const rows = await db
    .select({ copy: tradeCopies, marketKey: tradeCopyLegs.marketKey, name: tradeTraderListings.name })
    .from(tradeCopyLegs)
    .innerJoin(tradeCopies, eq(tradeCopies.id, tradeCopyLegs.copyId))
    .leftJoin(tradeTraderListings, eq(tradeTraderListings.address, tradeCopies.traderAddress))
    .where(and(eq(tradeCopyLegs.owedWaits, true), eq(tradeCopies.status, "active")))
  for (const { copy, marketKey, name } of rows) {
    await queued(`copier ${copy.copierUserId} ${copy.copierWalletId}`, async () => {
      const leg = await legOf(copy.id, marketKey)
      if (!leg?.owedWaits || (await workingOrders(copy.id, marketKey))) return
      const wallet = await findWallet(copy.copierUserId, copy.copierWalletId)
      if (!wallet || (await whyCopierCannotTrade(copy, wallet, now))) return
      const szi = (await copierPositions(copy.copierUserId, wallet)).get(marketKey)?.szi ?? 0
      const { holds, settled } = await copyHolds(copy, wallet, leg, szi)
      if (!settled && !stoppedWaiting(leg, now)) return
      await followOut(copy, traderName({ address: copy.traderAddress ?? "", name }), wallet, {
        legRow: leg,
        traderSz: leg.traderSz,
        before: null,
        szi,
        holds,
        settled: true,
        lastMoveAt: leg.lastMoveAt,
        traderTrade: { at: now, px: null },
      })
    }).catch((error) =>
      recordEngineError("copy-engine", `Selling what copy ${copy.id} owes on ${marketKey} failed`, error)
    )
  }
}

async function legOf(copyId: string, marketKey: string): Promise<LegRow | null> {
  const [row] = await db
    .select()
    .from(tradeCopyLegs)
    .where(
      and(eq(tradeCopyLegs.copyId, copyId), eq(tradeCopyLegs.marketKey, marketKey))
    )
  return row ?? null
}

/** The same sentence is already in the Journal from the last day. */
async function saidToday(
  copyId: string,
  marketKey: string,
  note: string,
  now: number
): Promise<boolean> {
  const [row] = await db
    .select({ id: tradeCopyNotes.id })
    .from(tradeCopyNotes)
    .where(
      and(
        eq(tradeCopyNotes.copyId, copyId),
        eq(tradeCopyNotes.marketKey, marketKey),
        eq(tradeCopyNotes.note, note),
        gt(tradeCopyNotes.createdAt, new Date(now - DAY_MS))
      )
    )
    .limit(1)
  return row !== undefined
}

/** Who else this wallet copies into this coin, or null. */
async function otherCopyOn(copy: CopyRow, marketKey: string): Promise<string | null> {
  const [row] = await db
    .select({
      address: tradeCopies.traderAddress,
      name: tradeTraderListings.name,
    })
    .from(tradeCopyLegs)
    .innerJoin(tradeCopies, eq(tradeCopies.id, tradeCopyLegs.copyId))
    .leftJoin(
      tradeTraderListings,
      eq(tradeTraderListings.address, tradeCopies.traderAddress)
    )
    .where(
      and(
        eq(tradeCopyLegs.marketKey, marketKey),
        eq(tradeCopyLegs.waiting, false),
        eq(tradeCopies.copierUserId, copy.copierUserId),
        eq(tradeCopies.copierWalletId, copy.copierWalletId),
        ne(tradeCopies.id, copy.id)
      )
    )
    .limit(1)
  return row?.address ? traderName({ address: row.address, name: row.name }) : null
}

/** A copy's order that can still buy, also one that is being called off. */
const canStillBuy = and(
  eq(tradeSmartLadders.kind, "watch"),
  eq(tradeSmartLadders.status, "active"),
  sql`${tradeSmartLadders.plan}->>'copyId' is not null`,
  sql`${tradeSmartLadders.plan}->>'reduceOnly' = 'false'`
)
const notCalledOff = sql`${tradeSmartLadders.plan}->>'phase' <> 'stopping'`

/** This copy's own orders that can still buy, on one coin or on all of them. */
async function workingEntries(copyId: string, marketKey?: string) {
  const rows = await db
    .select({
      marketKey: tradeSmartLadders.marketKey,
      plan: tradeSmartLadders.plan,
    })
    .from(tradeSmartLadders)
    .where(
      and(
        canStillBuy,
        sql`${tradeSmartLadders.plan}->>'copyId' = ${copyId}`,
        ...(marketKey ? [eq(tradeSmartLadders.marketKey, marketKey)] : [])
      )
    )
  return rows.map((row) => ({
    marketKey: row.marketKey,
    plan: row.plan as WatchPlan,
  }))
}

/** Whether a sale of this copy is still working on the coin. */
const workingSale = (copyId: string, marketKey: string) =>
  workingOrders(copyId, marketKey, sql`${tradeSmartLadders.plan}->>'reduceOnly' = 'true'`)

/** Whether any order of this copy, in or out, is still working on the coin. */
async function workingOrders(
  copyId: string,
  marketKey: string,
  which?: SQL
): Promise<boolean> {
  const [row] = await db
    .select({ id: tradeSmartLadders.id })
    .from(tradeSmartLadders)
    .where(
      and(
        eq(tradeSmartLadders.marketKey, marketKey),
        eq(tradeSmartLadders.status, "active"),
        sql`${tradeSmartLadders.plan}->>'copyId' = ${copyId}`,
        which
      )
    )
    .limit(1)
  return row !== undefined
}

/**
 * The most money in all copies at once, from Settings, Copy trade. Practice
 * money and real money are counted apart, each against the same number, so a
 * practice copy never keeps a real one from buying.
 */
async function overBudget(
  copy: CopyRow,
  wallet: TradeWallet,
  positions: ReadonlyMap<string, { szi: number; entryPx: number }>,
  here: { marketKey: string; mark: number }
): Promise<CopySkip | null> {
  const { budgetUsd } = await loadCopyDefaults()
  if (budgetUsd === null) return null
  const running = await db
    .select()
    .from(tradeCopies)
    .where(
      and(
        eq(tradeCopies.copierUserId, copy.copierUserId),
        isNotNull(tradeCopies.traderAddress),
        ne(tradeCopies.status, "stopped")
      )
    )
  const held = new Map([[wallet.id, positions]])
  let total = copy.dollarsPerTrade
  for (const one of running) {
    const its =
      one.copierWalletId === wallet.id
        ? wallet
        : await findWallet(one.copierUserId, one.copierWalletId)
    if (!its || its.kind !== wallet.kind) continue
    let holds = held.get(its.id)
    if (!holds) {
      holds = await copierPositions(one.copierUserId, its)
      held.set(its.id, holds)
    }
    total += await copiedOpenUsd(one, holds, here)
  }
  return total > budgetUsd + 1e-9
    ? { kind: "budget", wouldBeUsd: total, budgetUsd }
    : null
}

type LegToSave = {
  traderSz: number
  waiting: boolean
  orderKeys: string[]
  lastMoveAt: number | null
  /** Set as the copy buys in, and kept until it does again. */
  openedAt?: number
  /** Left out, nothing is owed. */
  owedFrom?: number | null
  owedWaits?: boolean
}

/**
 * Saves what the trader holds as the copy knows it, or answers false when the
 * copy is no longer running. The copy's row is held meanwhile, so a stop
 * lands before this or after it and never half way.
 */
async function saveLeg(copyId: string, marketKey: string, leg: LegToSave): Promise<boolean> {
  const { openedAt, ...rest } = leg
  const values = {
    ...rest,
    owedFrom: leg.owedFrom ?? null,
    owedWaits: leg.owedWaits ?? false,
    updatedAt: new Date(),
    ...(openedAt === undefined ? {} : { openedAt }),
  }
  return await db.transaction(async (tx) => {
    const [running] = await tx
      .select({ id: tradeCopies.id })
      .from(tradeCopies)
      .where(and(eq(tradeCopies.id, copyId), eq(tradeCopies.status, "active")))
      .for("update")
    if (!running) return false
    await tx
      .insert(tradeCopyLegs)
      .values({ copyId, marketKey, ...values })
      .onConflictDoUpdate({
        target: [tradeCopyLegs.copyId, tradeCopyLegs.marketKey],
        set: values,
      })
    return true
  })
}

/** Forgets a position. */
async function dropLeg(copyId: string, marketKey: string): Promise<void> {
  await db
    .delete(tradeCopyLegs)
    .where(
      and(eq(tradeCopyLegs.copyId, copyId), eq(tradeCopyLegs.marketKey, marketKey))
    )
}

/** Working smart orders on this coin that are not this copy's own. */
async function ownOrdersOn(copy: CopyRow, marketKey: string): Promise<boolean> {
  const [row] = await db
    .select({ id: tradeSmartLadders.id })
    .from(tradeSmartLadders)
    .where(
      and(
        eq(tradeSmartLadders.userId, copy.copierUserId),
        eq(tradeSmartLadders.walletId, copy.copierWalletId),
        eq(tradeSmartLadders.marketKey, marketKey),
        eq(tradeSmartLadders.status, "active"),
        sql`coalesce(${tradeSmartLadders.plan}->>'copyId', '') <> ${copy.id}`
      )
    )
    .limit(1)
  return row !== undefined
}

/** Copied dollars on this market in the last day, every copier together. */
async function copiedTodayUsd(marketKey: string, now: number): Promise<number> {
  const [row] = await db
    .select({
      usd: sql<number>`coalesce(sum(${tradeCopyFills.notionalUsd}), 0)`,
    })
    .from(tradeCopyFills)
    .where(
      and(
        eq(tradeCopyFills.marketKey, marketKey),
        gt(tradeCopyFills.at, now - DAY_MS)
      )
    )
  return Number(row?.usd ?? 0)
}

/**
 * Dollars in this copy right now: every coin it follows, at the price of today
 * where it has one and at what it paid otherwise, and what its orders are
 * still trying to buy. Without those, a trader who opens ten coins at once
 * would have all ten copied before the first one filled.
 */
async function copiedOpenUsd(
  copy: CopyRow,
  positions: ReadonlyMap<string, { szi: number; entryPx: number }>,
  here: { marketKey: string; mark: number }
): Promise<number> {
  const [legs, entries] = await Promise.all([
    db
      .select({ marketKey: tradeCopyLegs.marketKey })
      .from(tradeCopyLegs)
      .where(
        and(eq(tradeCopyLegs.copyId, copy.id), eq(tradeCopyLegs.waiting, false))
      ),
    workingEntries(copy.id),
  ])
  let total = 0
  for (const leg of legs) {
    const held = positions.get(leg.marketKey)
    if (!held) continue
    const px = leg.marketKey === here.marketKey ? here.mark : held.entryPx
    total += Math.abs(held.szi) * px
  }
  for (const { marketKey, plan } of entries) {
    const held = Math.abs(positions.get(marketKey)?.szi ?? 0)
    const left = plan.sz - Math.max(0, held - plan.heldAtStart)
    total += Math.max(0, left) * plan.triggerPx
  }
  return total
}

/**
 * Calls off this copy's unfinished buying on a coin: marked stopping, and the
 * engine's next pass takes back what was sent.
 *
 * Under the wallet's lock, because a pass that has already read the order
 * writes all of it back when it is done, and the mark with it.
 */
async function stopCopyEntries(copy: CopyRow, marketKey: string): Promise<void> {
  const entries = await workingEntries(copy.id, marketKey)
  if (entries.every(({ plan }) => plan.phase === "stopping")) return
  await withWalletPlanWrite(copy.copierUserId, copy.copierWalletId, async () => {
    await db
      .update(tradeSmartLadders)
      .set({
        // Unpaused as well: the engine skips a paused row, and a paused copy
        // order marked stopping would otherwise never be taken back. The same
        // rule `cancelWatchOrder` follows.
        plan: sql`${tradeSmartLadders.plan} || '{"phase":"stopping","paused":false,"pauseReason":null,"refusalStreak":0}'::jsonb`,
        updatedAt: new Date(),
      })
      .where(
        and(
          canStillBuy,
          notCalledOff,
          eq(tradeSmartLadders.marketKey, marketKey),
          sql`${tradeSmartLadders.plan}->>'copyId' = ${copy.id}`
        )
      )
  })
}

/**
 * Writes the copy's opening order: a limit that rests just off the price and
 * follows it, and gives up once the price has run past the copier's
 * allowance from the trader's price. The engine places it.
 *
 * The leg is saved with it and first, so no order is ever working that nobody
 * follows, and nothing is written for a copy stopped meanwhile.
 */
async function openCopyEntry(
  copy: CopyRow,
  wallet: TradeWallet,
  input: {
    marketKey: string
    side: TradeSide
    sz: number
    leverage: number
    maxLeverage: number
    traderPx: number
    heldAtStart: number
    traderTrade: WatchPlan["traderTrade"]
    rules: NonNullable<Awaited<ReturnType<typeof userMarketRules>>>
    leg: LegToSave
  }
): Promise<void> {
  if (!hasWalletPlanWrite(copy.copierUserId, wallet.id)) {
    return await withWalletPlanWrite(copy.copierUserId, wallet.id, () =>
      openCopyEntry(copy, wallet, input)
    )
  }
  const now = new Date()
  const plan: WatchPlan = {
    triggerPx: input.traderPx,
    side: input.side,
    sz: floorSize(input.sz, input.rules.sizeDecimals),
    leverage: input.leverage,
    maxLeverage: input.maxLeverage,
    sizeDecimals: input.rules.sizeDecimals,
    minOrderSize: input.rules.minOrderSize ?? null,
    minOrderValueUsd: input.rules.minOrderValueUsd ?? null,
    priceTick: input.rules.priceTick,
    // A copy carries no stop of its own. The trader's stop reaches it as a
    // sale, and any stop the copier sets by hand stays theirs.
    tpPx: null,
    slPx: null,
    reduceOnly: false,
    riskSized: false,
    maker: true,
    heldAtStart: input.heldAtStart,
    chaseGiveUp: copy.priceAllowance,
    phase: "taking",
    sent: false,
    clientOrderId: null,
    orderId: null,
    orderPx: null,
    missingSince: 0,
    heldWhenPlaced: 0,
    ownSz: null,
    ownStop: null,
    chasedAt: 0,
    chases: 0,
    startedAt: now.getTime(),
    copyId: copy.id,
    traderTrade: input.traderTrade,
  }
  if (!(await saveLeg(copy.id, input.marketKey, input.leg))) return
  await db.insert(tradeSmartLadders).values({
    userId: copy.copierUserId,
    id: randomUUID(),
    walletId: wallet.id,
    marketKey: input.marketKey,
    kind: "watch",
    status: "active",
    plan,
    createdAt: now,
    updatedAt: now,
  })
}
