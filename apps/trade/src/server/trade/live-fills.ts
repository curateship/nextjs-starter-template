import {
  and,
  desc,
  eq,
  gt,
  inArray,
  like,
  lt,
  sql,
  or,
  notExists,
} from "drizzle-orm"
import { alias } from "drizzle-orm/pg-core"
import { rememberEngineTimestamp } from "./engine-memory"

import {
  marketChartHref,
  marketKey,
  parseMarketKey,
  type WalletOrderFill,
  type WalletPortfolio,
} from "@/lib/protocols/contracts"
import {
  buildLiveTrades,
  fillsOutsideTrades,
  gridLevelName,
  gridRoundTrips,
  journalPageCursor,
  journalTradePageCursor,
  type LiveFill,
  type LiveTrade,
  type LiveTriggerKind,
  type LiveTriggerRecord,
} from "@/lib/trade/live-trades"
import { liveRefusalKey, type LiveRefusal } from "@/lib/trade/live"
import type { TradeSide } from "@/lib/trade/paper"
import {
  ANNOUNCED_IF_NEWER_MS,
  fillNoticeWords,
  fillWasExit,
  ladderFillNoticeWords,
  triggerNoticeWords,
  type GridSaleMoney,
} from "@/lib/trade/trade-notice-words"
import type { TradeWallet } from "@/lib/trade/wallets"
import { writeTradeNotice } from "@/server/trade/notices"
import { scrubSecrets } from "@/server/protocols/scrub"
import { OVERRODE_PREFIX, overrodeNames } from "@/lib/trade/trading-rules"
import { copyHref } from "@/lib/copy-trade/copy-trade-search"
import { copiesOfOrders, recordFreshCopiedFills, stampCopiedTrades, type CopiedOrder } from "@/server/trade/copy-ledger"
import {
  db,
  lockWalletForPlan,
  outsideWalletPlanWrite,
  type CustomShellDb,
} from "@/server/trade/db"
import {
  getProtocol,
  ordersOf,
  pricesEverySale,
} from "@/server/protocols/registry"
import { stampGridFills } from "@/server/trade/grid-fills"
import { stampFillOwners } from "@/server/trade/fill-owners"
import { stampFillAims } from "@/server/trade/order-aims"
import {
  bumpTradeHistory,
  tradeHistoryStamp,
} from "@/server/trade/history-version"
import {
  tradeLiveFills,
  tradeLiveJournal,
  tradeLiveTriggers,
  tradeGridOrderRungs,
  tradeSmartLadders,
  tradeWallets,
} from "@/server/trade/schema"
import { recordEngineError } from "@/server/trade/engine-errors"

/**
 * The real trading history, kept.
 *
 * The exchange is the only thing that knows what a trade actually made, and it
 * only knows for as long as it feels like keeping the fill. So the fills are
 * copied here as they appear, and the Journal is built from the copy — which
 * also means a trade placed from the exchange's own site, or a stop that fired
 * at three in the morning, is in the record exactly like one this app placed.
 *
 * The sweep rides along with the poll that already asks every live wallet what
 * it holds. That is deliberate: it needs no worker of its own, and it means
 * the history catches up the moment the app is opened rather than only while
 * somebody is watching. Nothing here can take the poll down — a wallet the
 * exchange will not answer for simply keeps yesterday's history.
 */

/** No point asking the exchange for new fills more often than this. */
const SWEEP_EVERY_MS = 30_000

/**
 * The same sweep when nobody has the Journal on screen.
 *
 * **Not "never".** The Journal is only DRAWN when it is open, but the record
 * behind it is what sends the bell notice — a stop that fires at three in the
 * morning has to be written down whether or not a tab is showing, or the
 * notice never arrives and the row appears whenever somebody next looks. The
 * engine covers this for wallets running ladders and only those, so a plain
 * wallet holding one position has nothing else keeping its record.
 *
 * Two minutes rather than thirty seconds: four times less traffic, which is
 * the point on a venue allowing sixty requests a minute, while a fill is
 * still written down and announced within a couple of minutes of happening.
 */
const UNWATCHED_SWEEP_EVERY_MS = 120_000

/**
 * How long this wallet waits between reads of its trade history.
 *
 * Its own function so the rule can be pinned by a test: **unwatched means
 * slower, never off.** Turning it off is the tempting simplification and it
 * silently breaks the bell notice for a stop that fires overnight on a wallet
 * with no ladder — the engine only keeps the record for wallets running
 * orders.
 */
export function sweepWaitMs(watched: boolean): number {
  return watched ? SWEEP_EVERY_MS : UNWATCHED_SWEEP_EVERY_MS
}

/**
 * Let the next read sweep straight away, whatever the clock says.
 *
 * **The wait above is for idle polling, not for something just done.** After
 * a close, the Journal row is built from the fill the close made — so with
 * the ordinary wait in the way, the trade appeared up to half a minute later
 * and looked like it had not been recorded at all. Anything that has just
 * made a fill says so here, and the read that follows it picks the fill up.
 */
export function sweepSoon(userId: string, walletId: string): void {
  const key = `${userId}:${walletId}`
  sweptAt.delete(key)
  waitedFor.add(key)
}

/** Wallets whose next read should WAIT for the sweep rather than pass it by. */
const waitedFor = new Set<string>()

/**
 * Whether this read should wait for the sweep before answering.
 *
 * True exactly once, for a wallet that has just made a fill. Every other read
 * carries on past the sweep as it always has — waiting on all of them is what
 * made the whole panel sit on a spinner while an exchange was asked about
 * months of old trades nobody was looking at.
 */
/** The same question without spending the answer — see `loadLivePortfolio`. */
export function sweepWouldBeWaitedFor(
  userId: string,
  walletId: string
): boolean {
  return waitedFor.has(`${userId}:${walletId}`)
}

export function sweepIsWaitedFor(userId: string, walletId: string): boolean {
  const key = `${userId}:${walletId}`
  if (!waitedFor.has(key)) return false
  waitedFor.delete(key)
  return true
}

/**
 * A minute of overlap on every sweep after the first. A fill that lands
 * between two passes must not fall down the gap, and re-reading one is free:
 * the fill's own id is part of the primary key.
 */
const OVERLAP_MS = 60_000

/** How many finished trades the tab reads back. */
const MAX_TRADES = 500

/**
 * How many fills are read to build them.
 *
 * Bounded because this runs on the poll, every few seconds, against a database
 * that is a long way off — an account two years old must not make the panel
 * slower every week. The newest are kept, which is the end of the list the tab
 * shows anyway, and a trade cut in half by the limit is dropped rather than
 * half-drawn: its closing fill says "Close" and `buildLiveTrades` leaves those
 * alone when nothing is held.
 */
const MAX_FILLS = 4_000

/**
 * The trigger memo is a cache, not a record — the row in the database is the
 * record. Emptied when it gets silly so a server that has been up for months
 * does not hold every stop anybody ever set.
 */
const MAX_REMEMBERED_TRIGGERS = 5_000

/** How many old closing orders are looked up per sweep. See `resolveClosingOrders`. */
const MAX_LOOKUPS = 8

/** Keeps a catch-up batch below the database's parameter limit. */
const NOTICE_LOOKUP_CHUNK = 500

/** When each wallet was last asked, so a four-second poll does not. */
const sweptAt = new Map<string, number>()

/**
 * Trigger orders already written this run. The poll sees the same waiting stop
 * every few seconds for as long as the position is open; without this it would
 * write a row that conflicts and does nothing, several times a minute, forever.
 */
const writtenTriggers = new Set<string>()

/**
 * One live wallet's new fills, and whatever protection is sitting on its
 * positions right now.
 *
 * Never throws. This is bookkeeping hung off a read that has to keep working:
 * a failed sweep means the Journal is a few minutes behind, and a failed poll
 * means the screen goes blank.
 */
export async function sweepLiveFills(
  userId: string,
  wallet: TradeWallet,
  portfolio: WalletPortfolio,
  /** Decrypts on demand, for venues whose history needs the key. */
  credential: () => string | null,
  /** Whether the Journal is on screen. False only slows this down. */
  watched = true,
  /** A fill just happened in Trade, so idle history limits must not hide it. */
  force = false
): Promise<void> {
  try {
    await recordTriggers(userId, wallet, portfolio)
    await hearWalletFills(userId, wallet, credential, watched, force)
  } catch (error) {
    // Loud, because a silent gap here is a Journal that quietly stops growing.
    recordEngineError("live-fills", "trade_live_fills sweep failed", error)
  }
}

/**
 * One live wallet's new fills, without the protection read the sweep above
 * starts with.
 *
 * The sweep's own second half, and what the engine calls for a trader being
 * copied: somebody copying a trader needs that trader's trades heard while
 * the trader's own app is closed, and needs nothing about their stops. On an
 * exchange that pushes fills this keeps the push open and asks for nothing;
 * on one that has to be asked, it asks on the same clock the sweep does.
 */
async function hearWalletFills(
  userId: string,
  wallet: TradeWallet,
  credential: () => string | null,
  watched = true,
  force = false
): Promise<void> {
  try {
    if (!wallet.address) return

    const orders = ordersOf(getProtocol(wallet.protocol))
    orders.watchFills?.(
      wallet.network,
      wallet.address,
      `${userId}:${wallet.id}`,
      credential,
      (fill) => {
        void outsideWalletPlanWrite(() =>
          recordLiveFills(userId, wallet, [fill])
        )
      }
    )

    const walletKey = `${userId}:${wallet.id}`
    const now = Date.now()
    const last = sweptAt.get(walletKey) ?? 0
    const pushedRecovery = force
      ? true
      : orders.fillsNeedRecovery?.(wallet.network, wallet.address, credential)
    /**
     * How long this wallet waits between reads. Nobody looking at the Journal
     * makes it four times longer, never infinite — see
     * `UNWATCHED_SWEEP_EVERY_MS` for why the record still has to be kept.
     */
    const every = sweepWaitMs(watched)
    // A healthy pushed venue skips this read until its recovery flag asks for
    // one. The ordinary clock still limits that recovery read, so a dead
    // socket cannot turn the engine's one-second pass into a one-second poll.
    if (!force && orders.watchFills && !pushedRecovery) return
    // A dead pushed feed falls back to the same polling clock the venue used
    // before it had a feed. Without this check a socket outage turns the
    // engine's one-second pass into a one-second history poll, precisely when
    // the exchange is already unhealthy.
    if (!force && now - last < every) return
    rememberEngineTimestamp(sweptAt, walletKey, now)

    await resolveClosingOrders(userId, wallet, credential)

    const seen = await db
      .select({ at: sql<number>`coalesce(max(${tradeLiveFills.at}), 0)` })
      .from(tradeLiveFills)
      .where(
        and(
          eq(tradeLiveFills.userId, userId),
          eq(tradeLiveFills.walletId, wallet.id)
        )
      )
    // From scratch the first time — the exchange caps how far back it will go
    // on its own, and everything it still has is worth having.
    const since = Number(seen[0]?.at ?? 0)

    const fills = await orders.fills(
      wallet.network,
      wallet.address,
      since > 0 ? Math.max(0, since - OVERLAP_MS) : 0,
      credential,
      force ? "order" : "background",
      { userId, walletId: wallet.id }
    )
    await recordLiveFills(userId, wallet, fills)
  } catch (error) {
    recordEngineError("live-fills", "trade_live_fills sweep failed", error)
  }
}

/** The one idempotent storage path used by pushed fills and recovery reads. */
export async function recordLiveFills(
  userId: string,
  wallet: TradeWallet,
  fills: readonly WalletOrderFill[]
): Promise<void> {
  if (fills.length === 0) return
  try {
    const inserted = await db.transaction(async (tx) => {
      await lockWalletForPlan(tx, userId, wallet.id)
      const rows = await tx
        .insert(tradeLiveFills)
        .values(
          fills.map((fill) => ({
            userId,
            walletId: wallet.id,
            fillId: fill.fillId,
            orderId: fill.orderId,
            marketKey: marketKey({
              protocol: wallet.protocol,
              network: wallet.network,
              marketId: fill.marketId,
            }),
            side: fill.side as TradeSide,
            px: fill.px,
            sz: fill.sz,
            at: fill.at,
            closedPnl: fill.closedPnl,
            fee: fill.fee,
            dir: fill.dir.slice(0, 24),
            liquidation: fill.liquidation,
          }))
        )
        .onConflictDoNothing()
        // Which rows were actually NEW — the whole answer to "who gets told".
        // A recovery read re-inserting a month of history conflicts on every
        // row, returns nothing here, and announces nothing. And when the web
        // container and the engine both receive the same pushed fill, only the
        // one whose insert went in tells the person.
        .returning({ fillId: tradeLiveFills.fillId })
      const insertedIds = new Set(rows.map((row) => row.fillId))
      const enriched: WalletOrderFill[] = []
      // KuCoin can publish the execution before its closed-position history
      // has the final money. Find only the earlier rows that still say $0, so
      // a recovery batch does not issue one update for every old close it
      // contains.
      const enrichable = new Map(
        fills
          .filter(
            (fill) => !insertedIds.has(fill.fillId) && fill.closedPnl !== 0
          )
          .map((fill) => [fill.fillId, fill])
      )
      const zeroIds = new Set<string>()
      const enrichableIds = [...enrichable.keys()]
      for (
        let offset = 0;
        offset < enrichableIds.length;
        offset += NOTICE_LOOKUP_CHUNK
      ) {
        const chunk = enrichableIds.slice(offset, offset + NOTICE_LOOKUP_CHUNK)
        const found = await tx
          .select({ fillId: tradeLiveFills.fillId })
          .from(tradeLiveFills)
          .where(
            and(
              eq(tradeLiveFills.userId, userId),
              eq(tradeLiveFills.walletId, wallet.id),
              inArray(tradeLiveFills.fillId, chunk),
              eq(tradeLiveFills.closedPnl, 0)
            )
          )
        for (const row of found) zeroIds.add(row.fillId)
      }
      for (const fillId of zeroIds) {
        const fill = enrichable.get(fillId)
        if (!fill) continue
        // The first row already sent the immediate notice, saying "filled"
        // because it had no money yet. The money is written here, and the
        // notice is rewritten from it once this commits. An ordinary
        // duplicate finds no $0 row here and changes nothing.
        const changed = await tx
          .update(tradeLiveFills)
          .set({ closedPnl: fill.closedPnl })
          .where(
            and(
              eq(tradeLiveFills.userId, userId),
              eq(tradeLiveFills.walletId, wallet.id),
              eq(tradeLiveFills.fillId, fillId),
              eq(tradeLiveFills.closedPnl, 0)
            )
          )
          .returning({ fillId: tradeLiveFills.fillId })
        if (changed.length > 0) enriched.push(fill)
      }
      if (rows.length > 0 || enriched.length > 0) {
        await bumpTradeHistory(tx, userId, [wallet.id])
      }
      return { rows, enriched }
    })
    const insertedIds = new Set(inserted.rows.map((row) => row.fillId))
    const fresh = fills.filter((fill) => insertedIds.has(fill.fillId))
    // A close whose money arrived after its notice is announced again. The
    // notice key is the order's, so this rewrites the row already in the bell
    // in place: same time, same read dot, no second sound, and "filled"
    // becomes "lost $38.02". A stop or target behind it gets its own notice now,
    // because that notice waits for the money too. KuCoin is the venue that
    // does this: its sales carry no profit, only its closed positions do.
    await announceFills(userId, wallet, [...fresh, ...inserted.enriched])
    // The ones a copy's order made count towards what that copy made.
    if (fresh.length > 0) await recordFreshCopiedFills(userId, wallet, fresh)
  } catch (error) {
    recordEngineError("live-fills", "trade_live_fills write failed", error)
  }
}

/**
 * One bell notice per fresh order execution, and a second one straight away
 * when the execution came from a stop or a target this app already knew about.
 *
 * The known-trigger case is the common one — `recordTriggers` writes a stop
 * down while it rests on the position, long before it fires. A stop this app
 * never saw resting is learnt later by `resolveClosingOrders`, which sends the
 * same second notice then.
 *
 * Never throws. A notice that cannot be written is a log line, not a reason
 * for the fill sweep — or the trading pass driving it — to stop.
 */
async function announceFills(
  userId: string,
  wallet: TradeWallet,
  fresh: readonly WalletOrderFill[]
): Promise<void> {
  const cutoff = Date.now() - ANNOUNCED_IF_NEWER_MS
  // News, not history. A wallet's FIRST sweep writes months of old fills as
  // brand-new rows, and every one of them would pass the "was it inserted"
  // test — a bell with three hundred notices about last spring. Only a fill
  // made just now is worth a notice.
  const recent = fresh.filter((fill) => fill.at >= cutoff)
  if (recent.length === 0) return
  const knownByOrder = await triggerRowsByOrder(
    userId,
    wallet.id,
    recent.flatMap((fill) =>
      fill.closedPnl !== 0 && !fill.liquidation ? [fill.orderId] : []
    )
  )

  await db.transaction(async (tx) => {
    // Both the engine and web process can discover pieces. Serialize the
    // totals read and notice update so an older total cannot win a later write.
    await tx
      .select({ id: tradeWallets.id })
      .from(tradeWallets)
      .where(
        and(eq(tradeWallets.userId, userId), eq(tradeWallets.id, wallet.id))
      )
      .for("update")
    const orders = await loadFillNoticeOrders(tx, userId, wallet, recent)
    // Priced from the totals, inside the same lock, and never from the fresh
    // pieces this sweep happened to carry. The money and the dollars in the
    // headline are then two readings of one set of fills.
    //
    // In a savepoint of its own, because a failed read would otherwise take
    // the whole notice transaction down with it: PostgreSQL refuses every
    // later statement once one has errored, and a grid figure nobody could
    // work out is not a reason to lose the sweep's notices.
    const gridSales = await tx
      .transaction((priced) =>
        gridSaleMoneyByOrder(priced, userId, wallet, orders)
      )
      .catch((error) => {
        recordEngineError("live-fills", "grid sale money read failed", error)
        return {
          sales: new Map<string, GridSaleMoney>(),
          runs: new Map<string, number>(),
        }
      })
    // The same for the copies: without this read a copied fill reads as your own.
    const copiedBy = await tx
      .transaction((reading) =>
        copiesOfOrders(
          reading,
          userId,
          wallet.id,
          // A close the exchange forced is its own doing, and says so.
          orders.flatMap((fill) => (fill.orderId && !fill.liquidation ? [fill.orderId] : []))
        )
      )
      .catch((error) => {
        recordEngineError("live-fills", "copied order read failed", error)
        return new Map<string, CopiedOrder>()
      })
    const rungRows = await tx
      .select({
        orderId: tradeGridOrderRungs.orderId,
        ladderId: tradeGridOrderRungs.ladderId,
      })
      .from(tradeGridOrderRungs)
      .where(
        and(
          eq(tradeGridOrderRungs.userId, userId),
          eq(tradeGridOrderRungs.walletId, wallet.id),
          inArray(
            tradeGridOrderRungs.orderId,
            orders.map((fill) => fill.orderId)
          )
        )
      )
    const ladderByOrder = new Map(
      rungRows.map((row) => [row.orderId, row.ladderId])
    )
    const grouped = new Map<
      string,
      {
        ladderId: string
        marketKey: string
        fills: WalletOrderFill[]
      }
    >()
    const groupedOrderIds = new Set<string>()
    for (const fill of orders) {
      const ladderId = ladderByOrder.get(fill.orderId)
      // A grid rung's sale is an exit even when the venue booked it at $0,
      // and it gets its own notice priced on the rung.
      if (!ladderId || fillWasExit(fill) || fill.liquidation) continue
      const key = `${ladderId}:${fill.marketId}:${Math.floor(fill.at / 60_000)}`
      const group = grouped.get(key) ?? {
        ladderId,
        marketKey: marketKey({
          protocol: wallet.protocol,
          network: wallet.network,
          marketId: fill.marketId,
        }),
        fills: [],
      }
      group.fills.push(fill)
      grouped.set(key, group)
      groupedOrderIds.add(fill.orderId)
    }
    for (const group of grouped.values()) {
      const first = group.fills[0]
      const dollars = group.fills.reduce(
        (sum, fill) => sum + Math.abs(fill.px * fill.sz),
        0
      )
      await writeTradeNotice({
        userId,
        href: marketChartHref(group.marketKey),
        soundKind: "fill",
        database: tx,
        noticeKey: JSON.stringify([
          "ladder-fill",
          wallet.id,
          group.ladderId,
          Math.floor(first.at / 60_000),
        ]),
        ...ladderFillNoticeWords({
          marketKey: group.marketKey,
          count: group.fills.length,
          dollars,
          walletLabel: wallet.label,
          practice: wallet.network !== "mainnet",
        }),
      })
    }
    // A grid level's sale and the Pair Out rescue beside it are two orders and
    // one event, so the bell rings once. Whichever of them this sweep reads
    // first writes the notice; the other finds its event already rung and adds
    // nothing. Both carry the whole event's words, so a pair split across two
    // sweeps still ends up with one correct row rather than two halves.
    const rungEvents = new Set<string>()
    for (const fill of orders) {
      if (groupedOrderIds.has(fill.orderId)) continue
      try {
        await tx.transaction(async (noticeTx) => {
          const key = marketKey({
            protocol: wallet.protocol,
            network: wallet.network,
            marketId: fill.marketId,
          })
          const practice = wallet.network !== "mainnet"
          const copy = fill.liquidation ? undefined : copiedBy.get(fill.orderId)
          const sale = fill.liquidation
            ? undefined
            : gridSales.sales.get(`${key} ${fill.orderId}`)
          const already =
            sale?.eventId != null && rungEvents.has(sale.eventId)
          if (!already) {
            await writeTradeNotice({
              userId,
              href: copy ? copyHref(copy.copyId) : marketChartHref(key),
              soundKind: "fill",
              database: noticeTx,
              noticeKey: JSON.stringify(
                sale?.eventId
                  ? ["grid-sale", wallet.id, key, sale.eventId]
                  : [
                      "fill",
                      wallet.id,
                      key,
                      fill.orderId,
                      fill.orderId ? null : fill.fillId,
                      fill.side,
                      fill.dir,
                      fill.liquidation,
                    ]
              ),
              ...fillNoticeWords({
                marketKey: key,
                // The dollars name the coins the money was worked out on, so a
                // sale delivered in pieces cannot say one size and price the
                // other.
                side: fill.side,
                px: sale?.px ?? fill.px,
                sz: sale?.sz ?? fill.sz,
                closedPnl: fill.closedPnl,
                dir: fill.dir,
                entryPx: averageEntryOf(wallet.protocol, fill),
                ownRung: sale,
                runMoney: fill.liquidation
                  ? null
                  : gridSales.runs.get(`${key} ${fill.orderId}`),
                liquidation: fill.liquidation,
                walletLabel: wallet.label,
                practice,
                copiedFrom: copy?.trader,
              }),
            })
            // Only once it is really written. Marking the event first would
            // let a failed write swallow the whole event: this half logs its
            // error and moves on, and the other half finds the event already
            // rung and says nothing.
            if (sale?.eventId) rungEvents.add(sale.eventId)
          }
          if (fill.closedPnl === 0 || fill.liquidation) return
          const known = knownByOrder.get(fill.orderId)
          if (!known || (known.kind !== "stop" && known.kind !== "target"))
            return
          await writeTradeNotice({
            userId,
            href: marketChartHref(key),
            soundKind: "stop",
            database: noticeTx,
            noticeKey: JSON.stringify(["trigger", wallet.id, fill.orderId]),
            ...triggerNoticeWords({
              kind: known.kind,
              marketKey: key,
              side: fill.side,
              px: fill.px,
              closedPnl: fill.closedPnl,
              walletLabel: wallet.label,
              practice,
            }),
          })
        })
      } catch (error) {
        recordEngineError("live-fills", "trade fill notice failed", error)
      }
    }
  })
}

/**
 * Says the fills of these orders again, now that they are known to be a copy's.
 * An order can fill and ring before its id is written down. The key is the
 * order's, so the row in the bell is rewritten and nothing rings twice.
 */
export async function announceCopiedOrders(
  userId: string,
  wallet: TradeWallet,
  orderIds: readonly string[]
): Promise<void> {
  try {
    const rows = await db
      .select()
      .from(tradeLiveFills)
      .where(
        and(
          eq(tradeLiveFills.userId, userId),
          eq(tradeLiveFills.walletId, wallet.id),
          inArray(tradeLiveFills.orderId, [...orderIds])
        )
      )
    const fills = rows.flatMap((row) => {
      const marketId = parseMarketKey(row.marketKey)?.marketId
      return marketId ? [{ ...row, marketId, at: Number(row.at) }] : []
    })
    await announceFills(userId, wallet, fills)
  } catch (error) {
    recordEngineError("live-fills", "copied order notice failed", error)
  }
}

/**
 * What each fresh grid sale made on its own rung, keyed by market and order,
 * and what the whole run made when the sale left no coins.
 *
 * The same arithmetic as the chart arrows, the overview and the month grid
 * (`gridRoundTrips`), so the bell never names a figure those screens would
 * contradict. The whole stored history of the market is read, because the buy
 * a rung sells is usually hours or days older than the sale. An order whose
 * pieces are not every one of them a grid sale with its buy on hand keeps the
 * exchange's figure: half an answer would be worse than the one it replaced.
 *
 * A sale that ends a run is priced as the run instead, with the Journal's own
 * arithmetic (`buildLiveTrades`), so the bell and the Journal row say the same
 * number. That holds whoever sold it, a rung or a hand closing the grid, as
 * long as a grid bought or sold something in the run. See `runEndedWords`.
 */
async function gridSaleMoneyByOrder(
  database: CustomShellDb,
  userId: string,
  wallet: TradeWallet,
  fresh: readonly WalletOrderFill[]
): Promise<{
  sales: Map<string, GridSaleMoney>
  runs: Map<string, number>
}> {
  const out = new Map<string, GridSaleMoney>()
  const runs = new Map<string, number>()
  const closes = fresh.filter(
    (fill) => fill.orderId && !fill.liquidation && fillWasExit(fill)
  )
  if (closes.length === 0) return { sales: out, runs }
  const keyOf = (marketId: string) =>
    marketKey({
      protocol: wallet.protocol,
      network: wallet.network,
      marketId,
    })
  const marketKeys = [...new Set(closes.map((fill) => keyOf(fill.marketId)))]
  // Most fills are a ladder's or a hand's. Only a market that has ever run a
  // grid is worth reading its whole history for.
  const gridMarkets = await database
    .selectDistinct({ marketKey: tradeSmartLadders.marketKey })
    .from(tradeSmartLadders)
    .where(
      and(
        eq(tradeSmartLadders.userId, userId),
        eq(tradeSmartLadders.walletId, wallet.id),
        inArray(tradeSmartLadders.marketKey, marketKeys),
        eq(tradeSmartLadders.kind, "grid")
      )
    )
  if (gridMarkets.length === 0) return { sales: out, runs }
  const rows = await database
    .select()
    .from(tradeLiveFills)
    .where(
      and(
        eq(tradeLiveFills.userId, userId),
        eq(tradeLiveFills.walletId, wallet.id),
        eq(tradeLiveFills.hidden, false),
        inArray(
          tradeLiveFills.marketKey,
          gridMarkets.map((row) => row.marketKey)
        )
      )
    )
  const stamped = await stampGridFills(
    userId,
    [wallet.id],
    rows.map((row) => ({
      fillId: row.fillId,
      orderId: row.orderId,
      walletId: row.walletId,
      marketKey: row.marketKey,
      side: row.side as TradeSide,
      px: row.px,
      sz: row.sz,
      at: Number(row.at),
      closedPnl: row.closedPnl,
      fee: row.fee,
      dir: row.dir,
      liquidation: row.liquidation,
    })),
    database
  )
  const trips = gridRoundTrips(stamped)
  // Oldest first, and never the order the database happened to hand them
  // back in. `gridRoundTrips` sorts its own copy, but what a market holds
  // after a fill can only be counted by walking the fills in the order they
  // really happened.
  const inOrder = [...stamped].sort(
    (left, right) =>
      left.at - right.at || left.fillId.localeCompare(right.fillId)
  )
  const wanted = new Set(
    closes.map((fill) => `${keyOf(fill.marketId)} ${fill.orderId}`)
  )
  // What each market holds after each of its fills, so the notice can end with
  // what is left. Read off the same history the money came from rather than
  // asking the exchange, because the answer has to belong to the moment of the
  // sale and not to whenever the sweep happened to run.
  const heldAfterFill = new Map<string, number>()
  const heldByMarket = new Map<string, number>()
  for (const fill of inOrder) {
    const held =
      (heldByMarket.get(fill.marketKey) ?? 0) +
      (fill.side === "buy" ? fill.sz : -fill.sz)
    heldByMarket.set(fill.marketKey, held)
    heldAfterFill.set(fill.fillId, held)
  }
  const piecesByOrder = new Map<string, typeof stamped>()
  for (const fill of inOrder) {
    const key = `${fill.marketKey} ${fill.orderId}`
    const pieces = piecesByOrder.get(key)
    if (pieces) pieces.push(fill)
    else piecesByOrder.set(key, [fill])
  }
  /**
   * One order, priced on the coins its own level really sold.
   *
   * Kept once it is worked out: both halves of an event ask for each other, so
   * a two-order event would otherwise price every order twice.
   */
  const priceOrder = (key: string) => {
    const pieces = piecesByOrder.get(key)
    if (!pieces || pieces.length === 0) return null
    const priced = pieces.map((fill) => trips.get(fill.fillId))
    if (priced.some((trip) => trip === undefined)) return null
    const sz = pieces.reduce((sum, fill) => sum + fill.sz, 0)
    if (sz <= 0) return null
    const names = new Set(priced.map((trip) => trip?.name))
    const rungs = new Set(priced.map((trip) => trip?.rung))
    const [name] = names
    const [rung] = rungs
    const last = pieces[pieces.length - 1]
    return {
      name: gridLevelName(
        names.size === 1 ? name : undefined,
        rungs.size === 1 ? rung : undefined
      ),
      money: priced.reduce((sum, trip) => sum + (trip?.money ?? 0), 0),
      dollars: pieces.reduce((sum, fill) => sum + fill.px * fill.sz, 0),
      sz,
      px: pieces.reduce((sum, fill) => sum + fill.px * fill.sz, 0) / sz,
      pairOut: last.gridPairOut === true,
      eventId: last.gridEventId,
      direction: last.gridDirection ?? "long",
      at: last.at,
      heldAfter: heldAfterFill.get(last.fillId) ?? null,
    }
  }

  const halves = new Map<string, ReturnType<typeof priceOrder>>()
  const halfOf = (key: string) => {
    const found = halves.get(key)
    if (found !== undefined) return found
    const made = priceOrder(key)
    halves.set(key, made)
    return made
  }

  // Every order of an event, found anywhere in the history: the two halves can
  // reach the app in different sweeps, and a notice that named only the half
  // it had seen would be wrong until the other arrived.
  const ordersByEvent = new Map<string, string[]>()
  for (const [key, pieces] of piecesByOrder) {
    const eventId = pieces[pieces.length - 1].gridEventId
    if (!eventId) continue
    const found = ordersByEvent.get(eventId)
    if (found) found.push(key)
    else ordersByEvent.set(eventId, [key])
  }
  for (const key of wanted) {
    const own = halfOf(key)
    if (!own) continue
    const siblings = own.eventId
      ? (ordersByEvent.get(own.eventId) ?? [key])
      : [key]
    const found = siblings
      .map((sibling) => halfOf(sibling))
      .filter((half) => half !== null)
      // The level's own sale speaks first; the rescue it paid for follows.
      .sort(
        (left, right) =>
          Number(left.pairOut) - Number(right.pairOut) || left.at - right.at
      )
    // A half the history cannot price is left out rather than guessed at, so
    // the notice says the halves it can stand behind and no total that counts
    // a figure nobody worked out.
    const said = found.length > 0 ? found : [own]
    // By time, not by the order the sentence reads in: the halves are sorted
    // to say the level's own sale first, and a venue can still report the
    // rescue's fill before it.
    const last = said.reduce((latest, piece) =>
      piece.at > latest.at ? piece : latest
    )
    out.set(key, {
      halves: said.map((piece) => ({
        name: piece.name,
        money: piece.money,
        dollars: piece.dollars,
      })),
      money: said.reduce((sum, piece) => sum + piece.money, 0),
      holdingUsd:
        last.heldAfter === null ? null : Math.abs(last.heldAfter) * last.px,
      sz: own.sz,
      px: own.px,
      direction: own.direction,
      // Named after the event even while only one half can be priced, so the
      // second half rewrites that one row instead of adding another.
      eventId: own.eventId ?? null,
    })
  }
  for (const trade of buildLiveTrades(stamped, new Map())) {
    const last = trade.fills[trade.fills.length - 1]
    const key = `${trade.marketKey} ${last.orderId}`
    if (!wanted.has(key)) continue
    if (!trade.fills.some((fill) => fill.grid)) continue
    runs.set(key, trade.pnl)
  }
  return { sales: out, runs }
}

/** Read totals from stored fills, including pieces delivered by earlier calls. */
async function loadFillNoticeOrders(
  database: CustomShellDb,
  userId: string,
  wallet: TradeWallet,
  fresh: readonly WalletOrderFill[]
): Promise<WalletOrderFill[]> {
  const wanted = [
    ...new Map(
      fresh.map((fill) => [
        JSON.stringify([
          fill.marketId,
          fill.orderId,
          fill.orderId ? null : fill.fillId,
        ]),
        fill,
      ])
    ).values(),
  ]
  const result: WalletOrderFill[] = []
  // An unnamed order must never combine unrelated fills.
  const unnamedFill = sql`case when ${tradeLiveFills.orderId} = '' then ${tradeLiveFills.fillId} else '' end`
  for (let offset = 0; offset < wanted.length; offset += NOTICE_LOOKUP_CHUNK) {
    const rows = await database
      .select({
        fillId: sql<string>`min(${tradeLiveFills.fillId})`,
        orderId: tradeLiveFills.orderId,
        marketKey: tradeLiveFills.marketKey,
        side: tradeLiveFills.side,
        dir: tradeLiveFills.dir,
        liquidation: tradeLiveFills.liquidation,
        px: sql<number>`sum(${tradeLiveFills.px} * ${tradeLiveFills.sz}) / nullif(sum(${tradeLiveFills.sz}), 0)`,
        sz: sql<number>`sum(${tradeLiveFills.sz})`,
        at: sql<number>`max(${tradeLiveFills.at})`.mapWith(Number),
        closedPnl: sql<number>`sum(${tradeLiveFills.closedPnl})`,
        fee: sql<number>`sum(${tradeLiveFills.fee})`,
      })
      .from(tradeLiveFills)
      .where(
        and(
          eq(tradeLiveFills.userId, userId),
          eq(tradeLiveFills.walletId, wallet.id),
          or(
            ...wanted.slice(offset, offset + NOTICE_LOOKUP_CHUNK).map((fill) =>
              and(
                eq(
                  tradeLiveFills.marketKey,
                  marketKey({
                    protocol: wallet.protocol,
                    network: wallet.network,
                    marketId: fill.marketId,
                  })
                ),
                fill.orderId
                  ? eq(tradeLiveFills.orderId, fill.orderId)
                  : eq(tradeLiveFills.fillId, fill.fillId)
              )
            )
          )
        )
      )
      .groupBy(
        tradeLiveFills.orderId,
        tradeLiveFills.marketKey,
        tradeLiveFills.side,
        tradeLiveFills.dir,
        tradeLiveFills.liquidation,
        unnamedFill
      )
      .orderBy(
        sql`min(${tradeLiveFills.at})`,
        sql`min(${tradeLiveFills.fillId})`
      )
    for (const row of rows) {
      const market = parseMarketKey(row.marketKey)
      if (!market) throw new Error("TRADE_FILL_MARKET_KEY")
      result.push({ ...row, marketId: market.marketId })
    }
  }
  return result
}

/**
 * The average entry the exchange measured a close against, worked back from
 * its own two numbers: a long banks (sale price − entry) × size, a short banks
 * (entry − buy-back price) × size, so the entry is the price less or plus the
 * money per coin.
 *
 * **Null on an exchange that does not price every sale.** The arithmetic only
 * holds when the money belongs to the very fill it sits on. KuCoin and
 * Lighter pay out the whole position's figure and land it on one fill, so an
 * entry worked back from it would be a number nobody can check.
 *
 * Asked of the exchange's own entry rather than by name. Which venues those
 * are is the exchange's fact, written once beside it, and
 * `fence.test.ts` fails any shared file that asks which exchange it holds.
 */
function averageEntryOf(
  protocol: TradeWallet["protocol"],
  fill: Pick<WalletOrderFill, "side" | "px" | "sz" | "closedPnl">
): number | null {
  if (!pricesEverySale(protocol) || fill.sz <= 0 || fill.closedPnl === 0) {
    return null
  }
  const perCoin = fill.closedPnl / fill.sz
  const entry = fill.side === "sell" ? fill.px - perCoin : fill.px + perCoin
  return Number.isFinite(entry) && entry > 0 ? entry : null
}

type TriggerNoticeRow = {
  orderId: string
  kind: LiveTriggerRecord
}

async function triggerRowsByOrder(
  userId: string,
  walletId: string,
  orderIds: readonly string[]
): Promise<Map<string, TriggerNoticeRow>> {
  const unique = [...new Set(orderIds)]
  const found = new Map<string, TriggerNoticeRow>()
  for (let index = 0; index < unique.length; index += NOTICE_LOOKUP_CHUNK) {
    const chunk = unique.slice(index, index + NOTICE_LOOKUP_CHUNK)
    try {
      const rows = await db
        .select({
          orderId: tradeLiveTriggers.orderId,
          kind: tradeLiveTriggers.kind,
        })
        .from(tradeLiveTriggers)
        .where(
          and(
            eq(tradeLiveTriggers.userId, userId),
            eq(tradeLiveTriggers.walletId, walletId),
            inArray(tradeLiveTriggers.orderId, chunk)
          )
        )
      for (const row of rows) found.set(row.orderId, row)
    } catch (error) {
      recordEngineError("live-fills", "trade fill trigger read failed", error)
    }
  }
  return found
}

/**
 * Asks the exchange what the orders that CLOSED things actually were.
 *
 * Watching for stops as they sit on a position only works from the day the
 * watching started, and it never sees a stop that moved up behind a winning
 * trade and fired before anybody looked. The exchange, though, still remembers
 * every order — so for any closing fill whose order is a mystery, it is simply
 * asked, and the answer is written down for good. That is what lets a trade
 * from months ago say "Stopped out" rather than a shrug.
 *
 * "It was not a trigger" is recorded too. Otherwise every ordinary close would
 * be asked about again on every sweep, forever.
 *
 * A handful per pass, oldest first. The exchange rations requests and this is
 * catching up on history — being finished in ten minutes rather than one is
 * not worth spending the ration on.
 */
async function resolveClosingOrders(
  userId: string,
  wallet: TradeWallet,
  credential: () => string | null
): Promise<void> {
  if (!wallet.address) return

  const unknown = await db
    .select({
      orderId: tradeLiveFills.orderId,
      marketKey: tradeLiveFills.marketKey,
    })
    .from(tradeLiveFills)
    .where(
      and(
        eq(tradeLiveFills.userId, userId),
        eq(tradeLiveFills.walletId, wallet.id),
        // Only fills that closed something. Asking about entries would double
        // the requests to answer a question nobody has about them.
        sql`${tradeLiveFills.closedPnl} <> 0`,
        sql`not exists (
          select 1 from ${tradeLiveTriggers} t
          where t.user_id = ${tradeLiveFills.userId}
            and t.wallet_id = ${tradeLiveFills.walletId}
            and t.order_id = ${tradeLiveFills.orderId}
        )`
      )
    )
    .groupBy(tradeLiveFills.orderId, tradeLiveFills.marketKey)
    .orderBy(tradeLiveFills.orderId)
    .limit(MAX_LOOKUPS)

  if (unknown.length === 0) return

  const ask = ordersOf(getProtocol(wallet.protocol)).orderInfo
  const rows: Array<{
    userId: string
    walletId: string
    orderId: string
    marketKey: string
    kind: LiveTriggerRecord
    px: number
  }> = []

  for (const one of unknown) {
    const marketId = parseMarketKey(one.marketKey)?.marketId ?? ""
    const info = await ask(
      wallet.network,
      wallet.address,
      one.orderId,
      marketId,
      credential
    )
    rows.push({
      userId,
      walletId: wallet.id,
      orderId: one.orderId,
      marketKey: one.marketKey,
      kind: info.kind,
      // Zero means "it was one, but the price is no longer knowable" — the
      // exchange clears a trigger price once it has fired. The chart draws no
      // line for it rather than a line at nothing.
      px: info.triggerPx ?? 0,
    })
  }

  const learnt = await db.transaction(async (tx) => {
    await lockWalletForPlan(tx, userId, wallet.id)
    const inserted = await tx
      .insert(tradeLiveTriggers)
      .values(rows)
      .onConflictDoNothing()
      .returning({
        orderId: tradeLiveTriggers.orderId,
        kind: tradeLiveTriggers.kind,
      })
    if (inserted.length > 0) {
      await bumpTradeHistory(tx, userId, [wallet.id])
    }
    return inserted
  })

  const learntNotices = learnt.filter(
    (
      one
    ): one is typeof one & {
      kind: "stop" | "target"
    } => one.kind === "stop" || one.kind === "target"
  )
  const madeByOrder = await recentFillsByOrder(
    userId,
    wallet.id,
    learntNotices.map((one) => one.orderId)
  )

  // The fills these orders made were announced without the stop fact, because
  // it was not known yet. Now it is, the second notice goes out — only from
  // the process whose insert actually went in, so two processes learning the
  // same order cannot both say it.
  for (const one of learntNotices) {
    try {
      const made = madeByOrder.get(one.orderId) ?? []
      if (made.length === 0) continue
      await writeTradeNotice({
        userId,
        href: marketChartHref(made[0].marketKey),
        soundKind: "stop",
        noticeKey: JSON.stringify(["trigger", wallet.id, one.orderId]),
        ...triggerNoticeWords({
          kind: one.kind,
          marketKey: made[0].marketKey,
          side: made[0].side,
          px: made[0].px,
          // One order can close in several fills; the person cares what the
          // whole order banked, not each slice.
          closedPnl: made.reduce((sum, fill) => sum + fill.closedPnl, 0),
          walletLabel: wallet.label,
          practice: wallet.network !== "mainnet",
        }),
      })
    } catch (error) {
      recordEngineError("live-fills", "trade trigger notice failed", error)
    }
  }
}

type RecentFillNoticeRow = {
  orderId: string
  marketKey: string
  side: TradeSide
  px: number
  closedPnl: number
}

async function recentFillsByOrder(
  userId: string,
  walletId: string,
  orderIds: readonly string[]
): Promise<Map<string, RecentFillNoticeRow[]>> {
  const unique = [...new Set(orderIds)]
  const found = new Map<string, RecentFillNoticeRow[]>()
  for (let index = 0; index < unique.length; index += NOTICE_LOOKUP_CHUNK) {
    const chunk = unique.slice(index, index + NOTICE_LOOKUP_CHUNK)
    try {
      const rows = await db
        .select({
          orderId: tradeLiveFills.orderId,
          marketKey: tradeLiveFills.marketKey,
          side: tradeLiveFills.side,
          px: tradeLiveFills.px,
          closedPnl: tradeLiveFills.closedPnl,
        })
        .from(tradeLiveFills)
        .where(
          and(
            eq(tradeLiveFills.userId, userId),
            eq(tradeLiveFills.walletId, walletId),
            inArray(tradeLiveFills.orderId, chunk),
            // News, not history — this path also catches up on stops from
            // months ago, and those belong in the Journal, not the bell.
            gt(tradeLiveFills.at, Date.now() - ANNOUNCED_IF_NEWER_MS)
          )
        )
      for (const row of rows) {
        const orderFills = found.get(row.orderId)
        if (orderFills) orderFills.push(row)
        else found.set(row.orderId, [row])
      }
    } catch (error) {
      recordEngineError("live-fills", "trade trigger fill read failed", error)
    }
  }
  return found
}

/**
 * The stop and target orders currently riding on this wallet's positions.
 *
 * Written once each and never updated: the row is a record of an order that
 * existed at a price, and a stop moved to a new price is a NEW order with a
 * new id, which gets its own row. That is what makes a fill months later still
 * matchable to the thing that caused it.
 */
async function recordTriggers(
  userId: string,
  wallet: TradeWallet,
  portfolio: WalletPortfolio
): Promise<void> {
  const rows: Array<{
    userId: string
    walletId: string
    orderId: string
    marketKey: string
    kind: LiveTriggerKind
    px: number
  }> = []

  for (const position of portfolio.positions) {
    const key = marketKey({
      protocol: wallet.protocol,
      network: wallet.network,
      marketId: position.marketId,
    })
    const legs: Array<[string | null, number | null, LiveTriggerKind]> = [
      [position.slOrderId, position.slPx, "stop"],
      ...position.targets.map(
        (target): [string | null, number | null, LiveTriggerKind] => [
          target.orderId,
          target.px,
          "target",
        ]
      ),
    ]
    for (const [orderId, px, kind] of legs) {
      if (!orderId || px === null) continue
      const memo = `${userId}:${wallet.id}:${orderId}`
      if (writtenTriggers.has(memo)) continue
      rows.push({
        userId,
        walletId: wallet.id,
        orderId,
        marketKey: key,
        kind,
        px,
      })
    }
  }

  if (rows.length === 0) return
  await db.transaction(async (tx) => {
    await lockWalletForPlan(tx, userId, wallet.id)
    const inserted = await tx
      .insert(tradeLiveTriggers)
      .values(rows)
      .onConflictDoNothing()
      .returning({ orderId: tradeLiveTriggers.orderId })
    if (inserted.length > 0) {
      await bumpTradeHistory(tx, userId, [wallet.id])
    }
  })
  // A lock timeout must leave these eligible for the next portfolio read.
  for (const row of rows) {
    if (writtenTriggers.size >= MAX_REMEMBERED_TRIGGERS) writtenTriggers.clear()
    writtenTriggers.add(`${userId}:${wallet.id}:${row.orderId}`)
  }
}

/**
 * Every finished real trade this person has, newest first.
 *
 * Read whole and paired in memory rather than in SQL: "flat to flat" is a walk
 * along a wallet's fills in order, which is a loop, not a query — and the loop
 * is `buildLiveTrades`, which is tested on its own and knows nothing about a
 * database.
 */
/**
 * How far back a refusal is still worth showing. A market refused this morning
 * and quietly working since is not news; the question this answers is "why is
 * nothing happening RIGHT NOW".
 */
const REFUSAL_SHOWN_FOR_MS = 6 * 60 * 60_000

/** Read cheaply: the newest few, then thinned to one per market in memory. */
const MAX_REFUSAL_ROWS = 200

/**
 * The last refusal in each wallet and market for each smart order, newest
 * first.
 *
 * **One per wallet, market and smart order, not all of them.** A full market
 * refuses every retry, so the honest reading of twenty identical rows is one
 * fact — "this market is refusing" — and twenty lines on screen would bury
 * the other markets. The newest carries the reason, and the count of how often is not
 * something a person can act on.
 *
 * Latest-per-market is done in memory rather than in SQL on purpose: it is a
 * handful of rows either way, and `distinct on` here would be a raw fragment
 * with unqualified column names, which this codebase has been bitten by.
 */
export async function loadLiveRefusals(
  userId: string,
  walletIds: readonly string[]
): Promise<LiveRefusal[]> {
  if (walletIds.length === 0) return []
  const later = alias(tradeLiveJournal, "later_order_result")
  const rows = await db
    .select({
      walletId: tradeLiveJournal.walletId,
      marketKey: tradeLiveJournal.marketKey,
      note: tradeLiveJournal.note,
      action: tradeLiveJournal.action,
      smartOrderId: tradeLiveJournal.smartOrderId,
      createdAt: tradeLiveJournal.createdAt,
    })
    .from(tradeLiveJournal)
    .where(
      and(
        eq(tradeLiveJournal.userId, userId),
        inArray(tradeLiveJournal.walletId, [...walletIds]),
        inArray(tradeLiveJournal.action, ["refused", "retrying"]),
        // Only progress notices clear on acceptance. A separate protection
        // failure must not disappear because an entry was accepted later.
        or(
          eq(tradeLiveJournal.action, "refused"),
          notExists(
            db
              .select({ id: later.id })
              .from(later)
              .where(
                and(
                  eq(later.userId, tradeLiveJournal.userId),
                  eq(later.walletId, tradeLiveJournal.walletId),
                  eq(later.marketKey, tradeLiveJournal.marketKey),
                  inArray(later.action, ["placed", "fill"]),
                  gt(later.createdAt, tradeLiveJournal.createdAt)
                )
              )
          )
        ),
        gt(
          tradeLiveJournal.createdAt,
          new Date(Date.now() - REFUSAL_SHOWN_FOR_MS)
        )
      )
    )
    .orderBy(desc(tradeLiveJournal.createdAt))
    .limit(MAX_REFUSAL_ROWS)

  const newest = new Map<string, LiveRefusal>()
  for (const row of rows) {
    // Rows arrive newest first, so the first one seen for a wallet, market
    // and smart order is the one to keep.
    const key = liveRefusalKey(row.walletId, row.marketKey, row.smartOrderId)
    if (newest.has(key)) continue
    // A refusal with nothing written on it explains nothing, and an empty
    // line under a level reads as a fault of its own.
    if (!row.note) continue
    newest.set(key, {
      walletId: row.walletId,
      marketKey: row.marketKey,
      smartOrderId: row.smartOrderId,
      // **Scrubbed again on the way out.** Everything written here has been
      // through the scrubber once, but `refuse()` journals whatever an error
      // happened to say, and an unexpected exception carries whatever was in
      // scope when it was thrown. That was tolerable while these rows only
      // ever sat in a table nobody read; now they are drawn on a page and
      // put in a tooltip, so they go through it a second time. It costs one
      // regex on a handful of rows.
      note: scrubSecrets(row.note),
      at: row.createdAt.getTime(),
      ...(row.action === "retrying" ? { retrying: true } : {}),
    })
  }
  return [...newest.values()]
}

/**
 * A short string that changes when `loadLiveHistory` would answer
 * differently: a fill arriving, one being binned, or a trigger being learnt
 * (which changes how a trade says it ended). Writers maintain the wallet's
 * version, so the poll reads only the selected wallet rows.
 */
export async function liveHistoryStamp(
  userId: string,
  walletIds: readonly string[]
): Promise<string> {
  return tradeHistoryStamp(userId, walletIds)
}

/**
 * The history, or `null` when it is exactly what the caller holds — judged
 * by the stamp above, which comes back either way for next time.
 */
export async function loadLiveHistoryIfChanged(
  userId: string,
  walletIds: readonly string[],
  knownStamp: string | undefined
): Promise<{
  history: Awaited<ReturnType<typeof loadLiveHistory>> | null
  stamp: string
}> {
  const stamp = await liveHistoryStamp(userId, walletIds)
  if (knownStamp !== undefined && knownStamp === stamp) {
    return { history: null, stamp }
  }
  return { history: await loadLiveHistory(userId, walletIds), stamp }
}

/** One stored real fill in the shape the trade builder reads. */
export function liveFillFromRow(row: typeof tradeLiveFills.$inferSelect): LiveFill {
  return {
    fillId: row.fillId,
    orderId: row.orderId,
    walletId: row.walletId,
    marketKey: row.marketKey,
    side: row.side,
    px: row.px,
    sz: row.sz,
    at: Number(row.at),
    closedPnl: row.closedPnl,
    fee: row.fee,
    dir: row.dir,
    liquidation: row.liquidation,
    live: true,
  }
}

export async function loadLiveHistory(
  userId: string,
  walletIds: readonly string[],
  before?: number,
  marketKeys?: readonly string[]
): Promise<{
  fills: LiveFill[]
  trades: LiveTrade[]
  nextBefore: number | null
}> {
  if (walletIds.length === 0 || marketKeys?.length === 0) {
    return { fills: [], trades: [], nextBefore: null }
  }

  const fillRows = await db
    .select()
    .from(tradeLiveFills)
    .where(
      and(
        eq(tradeLiveFills.userId, userId),
        inArray(tradeLiveFills.walletId, [...walletIds]),
        marketKeys
          ? inArray(tradeLiveFills.marketKey, [...marketKeys])
          : undefined,
        eq(tradeLiveFills.hidden, false),
        before === undefined ? undefined : lt(tradeLiveFills.at, before)
      )
    )
    .orderBy(desc(tradeLiveFills.at))
    .limit(MAX_FILLS)
  const orderIds = [...new Set(fillRows.map((row) => row.orderId))]
  const triggerRows =
    orderIds.length === 0
      ? []
      : await db
          .select()
          .from(tradeLiveTriggers)
          .where(
            and(
              eq(tradeLiveTriggers.userId, userId),
              inArray(tradeLiveTriggers.walletId, [...walletIds]),
              inArray(tradeLiveTriggers.orderId, orderIds)
            )
          )

  const raw: LiveFill[] = fillRows.map(liveFillFromRow)
  for (const protocol of new Set(
    raw.map((fill) => parseMarketKey(fill.marketKey)?.protocol)
  )) {
    if (!protocol) continue
    const loadNotes = getProtocol(protocol).orders?.executionNotes
    if (!loadNotes) continue
    const matching = raw.filter(
      (fill) => parseMarketKey(fill.marketKey)?.protocol === protocol
    )
    const notes = await loadNotes(
      userId,
      [...walletIds],
      matching.map((fill) => fill.orderId)
    )
    for (const fill of matching) fill.executionNote = notes.get(fill.orderId)
  }
  // Which of these a grid level made, before anything reads them. The arrows
  // and the Journal both ask, and a fill that arrived unstamped is read as a
  // ladder's. See `stampGridFills`.
  const fills = await stampFillOwners(
    userId,
    walletIds,
    await stampGridFills(userId, walletIds, raw)
  )
  // The price each fill's order was aimed at, for the Slippage columns; a
  // fired stop's or target's level stands in for an order this app never sent.
  await stampFillAims(
    userId,
    walletIds,
    fills,
    new Map(
      triggerRows
        .filter((row) => (row.kind === "stop" || row.kind === "target") && row.px > 0)
        .map((row) => [`${row.walletId}:${row.orderId}`, row.px])
    )
  )

  // "none" rows are answers, not triggers: they are there so the exchange is
  // never asked twice, and a trade they belong to simply says "Closed".
  const triggers = new Map(
    triggerRows
      .filter(
        (row): row is typeof row & { kind: LiveTriggerKind } =>
          row.kind === "stop" || row.kind === "target"
      )
      .map((row) => [
        row.orderId,
        { kind: row.kind, px: row.px > 0 ? row.px : null },
      ])
  )

  const allTrades = buildLiveTrades(fills, triggers)
  await attachOverrides(userId, walletIds, allTrades)
  const trades = allTrades.slice(0, MAX_TRADES)
  await stampCopiedTrades(userId, walletIds, trades)
  const cappedBefore =
    allTrades.length > trades.length ? journalTradePageCursor(trades) : null
  return {
    fills: fillsOutsideTrades(fills, allTrades),
    trades,
    nextBefore:
      cappedBefore ??
      (before !== undefined && fillRows.length < MAX_FILLS
        ? null
        : journalPageCursor(fills, allTrades)),
  }
}

/** Override rows older than this are not looked for. */
const OVERRIDE_LOOKBACK_MS = 90 * 24 * 60 * 60 * 1000
const MAX_OVERRIDE_ROWS = 500

/**
 * Puts each "Overrode: …" Journal row on the trade its entry became part of.
 *
 * The row is written when the entry is confirmed, which is before its fill:
 * a resting order or a ladder's rung can wait a long while. So a row belongs
 * to the earliest trade on the same wallet and coin that had a fill at or
 * after the row was written — the trade that was open when the order filled,
 * or the one it opened. An entry that was confirmed and then cancelled
 * without filling leaves its row on the next trade of that coin instead;
 * saying it once too often is the safe side.
 */
async function attachOverrides(
  userId: string,
  walletIds: readonly string[],
  trades: LiveTrade[]
): Promise<void> {
  if (trades.length === 0) return
  const rows = await db
    .select({
      walletId: tradeLiveJournal.walletId,
      marketKey: tradeLiveJournal.marketKey,
      note: tradeLiveJournal.note,
      createdAt: tradeLiveJournal.createdAt,
    })
    .from(tradeLiveJournal)
    .where(
      and(
        eq(tradeLiveJournal.userId, userId),
        inArray(tradeLiveJournal.walletId, [...walletIds]),
        like(tradeLiveJournal.note, `${OVERRODE_PREFIX}%`),
        gt(
          tradeLiveJournal.createdAt,
          new Date(Date.now() - OVERRIDE_LOOKBACK_MS)
        )
      )
    )
    .orderBy(desc(tradeLiveJournal.createdAt))
    .limit(MAX_OVERRIDE_ROWS)
  if (rows.length === 0) return

  const byMarket = new Map<string, LiveTrade[]>()
  for (const trade of trades) {
    const key = `${trade.walletId} ${trade.marketKey}`
    const list = byMarket.get(key)
    if (list) list.push(trade)
    else byMarket.set(key, [trade])
  }
  for (const list of byMarket.values()) {
    list.sort((left, right) => left.openedAt - right.openedAt)
  }

  for (const row of rows) {
    const names = overrodeNames(row.note)
    if (!names || names.length === 0) continue
    const at = row.createdAt.getTime()
    const list = byMarket.get(`${row.walletId} ${row.marketKey}`)
    const trade = list?.find((one) => one.closedAt >= at)
    if (!trade) continue
    const held = new Set(trade.overrode ?? [])
    for (const name of names) held.add(name)
    trade.overrode = [...held]
  }
}

export function loadLiveHistoryBefore(
  userId: string,
  walletIds: readonly string[],
  before: number
) {
  return loadLiveHistory(userId, walletIds, before)
}

/**
 * Takes one finished trade off the Journal, by hiding the fills it was made of.
 *
 * Hidden rather than deleted, because a deleted fill would come straight back:
 * the sweep asks the exchange for everything since the newest fill it holds, so
 * removing the newest ones lowers that mark and the next pass writes them
 * again. Hiding leaves the mark where it is, and the row that comes back
 * conflicts with the one already there and changes nothing.
 *
 * The trade is not stored anywhere — it is worked out from its fills — so
 * hiding them is what makes it go. Scoped by the person, so a request carrying
 * somebody else's fill id can only ever miss.
 */
export async function hideLiveTrade(
  userId: string,
  walletId: string,
  fillIds: readonly string[]
): Promise<void> {
  if (fillIds.length === 0) return
  await db.transaction(async (tx) => {
    await lockWalletForPlan(tx, userId, walletId)
    const hidden = await tx
      .update(tradeLiveFills)
      .set({ hidden: true })
      .where(
        and(
          eq(tradeLiveFills.userId, userId),
          eq(tradeLiveFills.walletId, walletId),
          inArray(tradeLiveFills.fillId, [...fillIds]),
          eq(tradeLiveFills.hidden, false)
        )
      )
      .returning({ fillId: tradeLiveFills.fillId })
    if (hidden.length > 0) await bumpTradeHistory(tx, userId, [walletId])
  })
}
