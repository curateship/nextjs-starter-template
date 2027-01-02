import { and, eq, inArray, isNotNull } from "drizzle-orm"

import {
  movesFromFills,
  type HeardFill,
  type HeardPiece,
  type MoveOnMarket,
} from "@/lib/copy-trade/trader-moves"
import { traderName } from "@/lib/copy-trade/trader-names"
import { parseMarketKey } from "@/lib/protocols/contracts"
import {
  FILLS_PER_PAGE,
  fillsPageCost,
  READ_COST,
  hostOf,
  readFillsSince,
  readTwapsSince,
  traderMarketKey,
  type HeardPage,
} from "@/server/protocols/hyperliquid/trader-reads"
import {
  listenToEveryTrade,
  stopListeningToTrades,
  tradesFeedState,
} from "@/server/protocols/hyperliquid/trades-feed"
import {
  actOnMove,
  callOffIdleEntries,
  finishLeaving,
  followsTheTrader,
  noteFailedCopy,
  sellWhatIsOwed,
  squareCopy,
  type CopyRow,
  type HeardLeverage,
} from "@/server/trade/copy-engine"
import {
  followedAddresses,
  FollowedTraders,
  forgetOldMoves,
} from "@/server/trade/copy-trade/followed"
import { holdingIn, readGroups, type HeldByGroup } from "@/server/trade/copy-trade/held-by-group"
import { measureOpenTrades } from "@/server/trade/copy-trade/open-trades"
import { loadListening, saveListenState } from "@/server/trade/copy-trade/settings"
import { db } from "@/server/trade/db"
import { recordEngineError } from "@/server/trade/engine-errors"
import {
  tradeCopies,
  tradeCopyLegs,
  tradeTraderHeard,
  tradeTraderListings,
} from "@/server/trade/schema"

/**
 * Hears the Hyperliquid wallets somebody copies or follows.
 *
 * The every-coin feed (`trades-feed.ts`) says that a wallet traded. For a
 * followed one that is enough (`followed.ts`). For a copied one it is only a
 * doorbell: a trade on that feed does not say which order it was part of, or
 * what the trader held before, and guessing either wrong buys the wrong
 * amount. So Trade asks Hyperliquid what the wallet did since it last looked,
 * and acts on that. A TWAP is a list and a question of its own, and all of it
 * is one order, so a copy buys once for it however many hours it runs.
 *
 * **Nothing is acted on twice.** `trade_trader_heard` keeps how far each
 * wallet has been heard, and a stretch of trades is claimed there before
 * anything is bought. Whoever loses the claim does nothing. The other side of
 * that is a step that fails, or an engine that stops, between claiming and
 * acting: nobody reads those trades again. So a wallet seen for the first time,
 * one with a copy that was started or resumed, and one whose last look failed
 * have their copies checked against what the trader holds now.
 *
 * **The same road covers a gap.** After the line drops, or a deploy, the
 * question "what since I last looked" already has the answer.
 *
 * **It stops with the engine.** `ladder-worker.ts` calls this on every pass.
 * When the calls stop, because trading is paused or another copy of the app
 * leads, the line closes by itself.
 */
const LOOK_EVERY_MS = 5_000
const SAY_EVERY_MS = 15_000
const TIDY_EVERY_MS = 60 * 60_000
/** No call for this long means the engine is not running here any more. */
const ENGINE_GONE_MS = 60_000
/** An order's pieces arrive together, so a short wait makes one read of them. */
const SETTLE_MS = 400
/** How long to give Hyperliquid's history to catch up with its own feed. */
const RETRY_MS = [500, 1_000, 2_000, 4_000, 8_000] as const
/**
 * When to come back for a piece no try found. A TWAP's piece has been listed 23
 * seconds late, and the tries end after 16. The last piece out has nothing
 * behind it to ring again, and the copy would keep the coins.
 */
const LOOK_AGAIN_MS = 30_000
/** When to put a trader's copies in step again after acting failed, longer each time. */
const ACT_AGAIN_MS = [...RETRY_MS, LOOK_AGAIN_MS] as const
/** Past this, a gap is not played back. Copies are put in step with now. */
const LONG_GAP_MS = 60 * 60_000
/** Older than this, a trade is surely in Hyperliquid's history. */
const SURELY_IN_MS = 60_000
/** How many pieces already acted on are remembered for one trader. */
const DONE_KEPT = 5_000
/**
 * What this may ask out of the 1,200 a minute, on top of Copy trade's own 300.
 * Counted in memory, because only the engine hears. It comes back all the time,
 * 300 a minute, and never by the clock: a trader who trades ten times a minute
 * used up a whole minute's share early, and the copy bought 51 seconds late.
 */
const BACK_PER_MS = 300 / 60_000
const MOST_AT_ONCE = 150

type CopiedTrader = {
  address: string
  /** Which copies of it run, and since when. */
  copies: string
  /** Heard on the feed and not yet read back, by id, with the time of each. */
  heard: Map<string, number>
  /** Read back and acted on. A line that opens again repeats old trades. */
  done: Set<string>
  /** Its copies have to be checked against what it holds now. */
  square: boolean
  /** Something may have been missed, so look even with nothing heard. */
  look: boolean
  /** When to look once more for a piece that was let go of. */
  againAt: number | null
  timer: ReturnType<typeof setTimeout> | null
  looking: boolean
  tries: number
  /** How many looks in a row a copy failed to act on. */
  failed: number
}

type Hearing = {
  copied: Map<string, CopiedTrader>
  followed: FollowedTraders
  startedAt: number
  drops: number
  cpu: NodeJS.CpuUsage
  memoryMb: number
  saidAt: number
  goneTimer: ReturnType<typeof setTimeout> | null
}

// On `globalThis`, like the feed itself: a module reloaded in place would
// otherwise listen beside its older self.
const scope = globalThis as { __tradeHearing?: Hearing }

let lookedAt = 0
let tidiedAt = 0
let room = MOST_AT_ONCE
let roomAt = 0

/** Room for a read now, or how long until there is. */
function take(cost: number, now = Date.now()): number {
  room = Math.min(MOST_AT_ONCE, room + Math.max(0, now - roomAt) * BACK_PER_MS)
  roomAt = now
  if (room < cost) return Math.ceil((cost - room) / BACK_PER_MS) + 50
  room -= cost
  return 0
}

/** What a read turned out to cost on top. It can go under nothing, and the next look waits longer. */
function spend(cost: number): void {
  room -= cost
}

/** Tests share this module, and one test's reads are not the next one's. */
export function resetHearingAllowance(): void {
  room = MOST_AT_ONCE
}

/** Called on every pass of the engine. It paces itself. */
export async function hearOutsideTraders(now = Date.now()): Promise<void> {
  if (now - lookedAt < LOOK_EVERY_MS) return
  lookedAt = now
  // A copy that stopped is finished with whether or not anything is heard.
  await callOffIdleEntries()
  await finishLeaving(now)
  await sellWhatIsOwed(now)
  await measureOpenTrades(now).catch((error) =>
    recordEngineError("copy-trade", "Counting what copies still hold failed", error)
  )
  if (now - tidiedAt > TIDY_EVERY_MS) {
    tidiedAt = now
    await forgetOldMoves(now)
  }
  const { listen } = await loadListening()
  const hearing = scope.__tradeHearing
  if (!listen) {
    if (hearing) stopHearing()
    return
  }
  const [copied, followed] = await Promise.all([
    copiedTraders(),
    followedAddresses(),
  ])
  // With nobody to hear it still listens, because its load is what the switch
  // is there to show first.
  const live = hearing ?? startHearing(now)
  setCopied(live, copied)
  lookAgain(live.copied.values(), now)
  live.followed.set(followed)
  // Asked only while the line is open, or what they do in between is missed.
  if (tradesFeedState().openSince) live.followed.load()
  if (live.goneTimer) clearTimeout(live.goneTimer)
  live.goneTimer = setTimeout(stopHearing, ENGINE_GONE_MS)
  live.goneTimer.unref?.()
  if (now - live.saidAt >= SAY_EVERY_MS) await sayState(live, now)
}

function startHearing(now: number): Hearing {
  const hearing: Hearing = {
    copied: new Map(),
    followed: new FollowedTraders(),
    startedAt: now,
    drops: 0,
    cpu: process.cpuUsage(),
    memoryMb: 0,
    saidAt: 0,
    goneTimer: null,
  }
  scope.__tradeHearing = hearing
  listenToEveryTrade({
    wants: (address) =>
      hearing.copied.has(address) || hearing.followed.has(address),
    onPiece: (piece) => hearPiece(hearing, piece),
    onLine: () => {
      hearing.followed.listenTo(tradesFeedState().hosts)
      hearing.followed.load()
      for (const trader of hearing.copied.values()) {
        trader.look = true
        ring(trader, 0)
      }
    },
    onDrop: () => {
      hearing.drops += 1
      hearing.followed.lineDropped(Date.now())
    },
  })
  return hearing
}

export function stopHearing(): void {
  const hearing = scope.__tradeHearing
  scope.__tradeHearing = undefined
  stopListeningToTrades()
  if (!hearing) return
  if (hearing.goneTimer) clearTimeout(hearing.goneTimer)
  for (const trader of hearing.copied.values()) {
    if (trader.timer) clearTimeout(trader.timer)
  }
  hearing.copied.clear()
}

function setCopied(hearing: Hearing, copied: ReadonlyMap<string, string>): void {
  for (const [address, trader] of hearing.copied) {
    if (copied.has(address)) continue
    if (trader.timer) clearTimeout(trader.timer)
    hearing.copied.delete(address)
  }
  for (const [address, copies] of copied) {
    const known = hearing.copied.get(address)
    if (known) {
      // A resumed copy has to sell what the trader sold meanwhile. A look that
      // is under way ends first, and the next pass comes back to this.
      if (known.copies === copies || known.looking) continue
      known.copies = copies
      known.square = true
      known.look = true
      ring(known, 0)
      continue
    }
    const trader: CopiedTrader = {
      address,
      copies,
      heard: new Map(),
      done: new Set(),
      square: true,
      look: true,
      againAt: null,
      timer: null,
      looking: false,
      tries: 0,
      failed: 0,
    }
    hearing.copied.set(address, trader)
    ring(trader, 0)
  }
}

function hearPiece(
  hearing: Pick<Hearing, "copied" | "followed">,
  piece: HeardPiece
): void {
  hearing.followed.hear(piece)
  const trader = hearing.copied.get(piece.address)
  if (!trader || trader.done.has(piece.fillId)) return
  trader.heard.set(piece.fillId, piece.at)
  ring(trader, SETTLE_MS)
}

/** Looks at what a trader did, after a moment. One look at a time. */
function ring(trader: CopiedTrader, afterMs: number): void {
  if (trader.timer || trader.looking) return
  trader.timer = setTimeout(() => {
    trader.timer = null
    void look(trader)
  }, afterMs)
}

/** Looks once more, at both lists, for what was let go of a while ago. */
export function lookAgain(traders: Iterable<CopiedTrader>, now: number): void {
  for (const trader of traders) {
    if (trader.againAt === null || now < trader.againAt) continue
    trader.againAt = null
    trader.look = true
    ring(trader, 0)
  }
}

const stillCopied = (trader: CopiedTrader) =>
  scope.__tradeHearing?.copied.get(trader.address) === trader

async function look(trader: CopiedTrader): Promise<void> {
  trader.looking = true
  let again: number | null = null
  try {
    again = await lookOnce(trader)
  } catch (error) {
    again = RETRY_MS[Math.min(trader.tries, RETRY_MS.length - 1)]
    trader.tries += 1
    trader.look = true
    // A single refused read is ordinary and the next try covers it.
    if (trader.tries === RETRY_MS.length) {
      recordEngineError(
        "copy-trade",
        `Reading what copied trader ${trader.address} did keeps failing`,
        error
      )
    }
  } finally {
    trader.looking = false
  }
  if (!stillCopied(trader)) return
  if (again !== null) ring(trader, again)
  else if (trader.look || trader.heard.size > 0) ring(trader, SETTLE_MS)
}

/**
 * One look: read, check nothing heard is missing, claim, act. Answers how
 * long to wait before looking again, or null when all of it was covered.
 *
 * From the claim on, `square` stands until every copy has acted, so whatever
 * fails in between is put right by the next look.
 */
export async function lookOnce(trader: CopiedTrader): Promise<number | null> {
  const { address } = trader
  const marks = await heardUpTo(address)
  // Trades from before this are not played back. A mark this old is a gap, or
  // only a trader who was quiet, and putting the copies in step is right for both.
  const oldest = Date.now() - LONG_GAP_MS
  const squaring = trader.square || marks.orders < oldest
  const hosts = squaring ? await hostsToSquare(address) : []
  const wait = take(fillsPageCost(0) + hosts.length * READ_COST.positions)
  if (wait > 0) return wait

  // What they hold is asked first, so its moment is one the trades cover.
  const groups: HeldByGroup = await readGroups(address, hosts)
  const unread = hosts.some((host) => !groups.has(host))
  const asked = Date.now()
  const orders = await readFillsSince(address, Math.max(marks.orders, oldest) + 1)
  const read = new Map(orders.fills.map((fill) => [fill.fillId, fill.at]))
  const missing = (upTo = Infinity) =>
    [...trader.heard].some(
      ([id, at]) => at > Math.min(marks.orders, marks.twaps) && at <= upTo && !read.has(id)
    )
  // A TWAP is in a list of its own. It is asked for when something may have
  // gone unheard, and when the first list still lacks a piece on a second look.
  // On the first, the list is usually only a moment behind the feed.
  let twaps: HeardPage | null = null
  if (trader.look || squaring || (trader.tries > 0 && missing())) {
    spend(fillsPageCost(0))
    twaps = await readTwapsSince(address, Math.max(marks.twaps, oldest) + 1)
    for (const fill of twaps.fills) read.set(fill.fillId, fill.at)
  }
  const pages = twaps ? [orders, twaps] : [orders]
  for (const page of pages) spend(fillsPageCost(page.rows) - fillsPageCost(0))

  // A full page can end in the middle of a moment, so that moment waits for
  // the next page, unless the whole page is that one moment.
  const ends = pages.flatMap(({ rows, fills, newest }) =>
    rows < FILLS_PER_PAGE || newest === null
      ? []
      : [Math.max(fills[0]?.at ?? newest, newest - 1)]
  )
  const cutShort = ends.length > 0
  const limit = Math.min(...[...groups.values()].map((group) => group.at), ...ends)
  if (!cutShort && trader.tries < RETRY_MS.length && missing(limit)) {
    trader.tries += 1
    return RETRY_MS[trader.tries - 1]
  }

  if (!cutShort && missing(limit)) trader.againAt = Date.now() + LOOK_AGAIN_MS

  // Each list is marked as heard by itself, up to its own newest trade. The
  // two are asked one after the other, and a trade that landed in between is
  // then still ahead of the mark of the list it is in.
  const markOf = (mark: number, page: HeardPage | null) =>
    page === null
      ? mark
      : Math.max(
          mark,
          Math.min(limit, Math.max(page.newest ?? 0, cutShort ? 0 : asked - SURELY_IN_MS))
        )
  const next = { orders: markOf(marks.orders, orders), twaps: markOf(marks.twaps, twaps) }
  if (!(await claim(address, marks, next))) return 0

  const fills = pages.flatMap((page) => page.fills).filter((fill) => fill.at <= limit)
  for (const fill of fills) trader.done.add(fill.fillId)
  for (const id of trader.done) {
    if (trader.done.size <= DONE_KEPT) break
    trader.done.delete(id)
  }
  for (const [id, at] of trader.heard) {
    // Past the last try, what the history never showed is let go of.
    if (
      trader.done.has(id) ||
      at <= Math.min(next.orders, next.twaps) ||
      trader.tries >= RETRY_MS.length
    ) {
      trader.heard.delete(id)
    }
  }
  trader.tries = 0
  trader.look = cutShort
  trader.square = true

  const copies = await copiesFollowing(address)
  // Leverage only matters to a move that puts money in. What is read for it is
  // newer than the trades in hand, so no copy is put in step with that.
  const opened = copies.length > 0 ? movesFromFills(fills).filter(putsIn) : []
  const askFor = new Set(opened.map((move) => hostOf(move.marketId)).filter((host) => !groups.has(host)))
  spend(askFor.size * READ_COST.positions)
  const newer = await readGroups(address, askFor).catch((): HeldByGroup => new Map())
  const known: HeldByGroup = new Map([...newer, ...groups])
  const acted = await Promise.all(
    copies.map(async ({ copy, trader: name, counted }) => {
      let whole = true
      for (const move of movesFromFills(uncounted(fills, copy, counted))) {
        const marketKey = traderMarketKey(move.marketId)
        try {
          await actOnMove(copy, name, marketKey, move, leverageOf(move, known))
        } catch (error) {
          whole = false
          recordEngineError(
            "copy-trade",
            `Copying ${address} into copy ${copy.id} failed`,
            error
          )
          await noteFailedCopy(copy, name, marketKey, error, putsIn(move))
        }
      }
      if (squaring && !cutShort) {
        try {
          await squareCopy(copy, name, groups)
        } catch (error) {
          whole = false
          recordEngineError("copy-trade", `Putting copy ${copy.id} in step failed`, error)
        }
      }
      return whole
    })
  )
  // A group that could not be read is asked again, and the copies there wait.
  if (acted.includes(false) || (unread && !cutShort)) {
    trader.look = true
    trader.failed += 1
    return ACT_AGAIN_MS[Math.min(trader.failed, ACT_AGAIN_MS.length) - 1]
  }
  trader.failed = 0
  trader.square = squaring && cutShort
  return cutShort ? 0 : null
}

/**
 * The pieces a copy has not answered yet. One from before it began or was
 * resumed is never copied. One older than its last trade in the coin turned up
 * late, and what the trader held after that trade counted it already. Left in,
 * either would be added into the next trade and sold a second time.
 */
function uncounted(
  fills: readonly HeardFill[],
  copy: CopyRow,
  counted: ReadonlyMap<string, number>
): HeardFill[] {
  return fills.filter(
    (fill) =>
      fill.at > (copy.heardFrom ?? 0) &&
      fill.at >= (counted.get(traderMarketKey(fill.marketId)) ?? 0)
  )
}

const putsIn = (move: MoveOnMarket) =>
  Math.abs(move.heldAfter) > Math.abs(move.heldBefore)

function leverageOf(move: MoveOnMarket, groups: HeldByGroup): HeardLeverage {
  if (!putsIn(move)) return null
  const holding = holdingIn(groups, move.marketId)
  return holding === undefined ? "unknown" : (holding?.leverage ?? "out")
}

/** The main market, and every group where a copy of this trader is in something. */
async function hostsToSquare(address: string): Promise<string[]> {
  const legs = await db
    .selectDistinct({ marketKey: tradeCopyLegs.marketKey })
    .from(tradeCopyLegs)
    .innerJoin(tradeCopies, eq(tradeCopies.id, tradeCopyLegs.copyId))
    .where(and(eq(tradeCopies.traderAddress, address), followsTheTrader))
  return [...new Set(["", ...legs.map((leg) => hostOf(parseMarketKey(leg.marketKey)?.marketId ?? ""))])]
}

/** How far each of a wallet's two lists has been heard. */
type Marks = { orders: number; twaps: number }

/** A wallet never heard starts now. */
async function heardUpTo(address: string): Promise<Marks> {
  const now = Date.now()
  await db
    .insert(tradeTraderHeard)
    .values({ address, heardUpTo: now, twapsUpTo: now })
    .onConflictDoNothing()
  const [row] = await db
    .select({ orders: tradeTraderHeard.heardUpTo, twaps: tradeTraderHeard.twapsUpTo })
    .from(tradeTraderHeard)
    .where(eq(tradeTraderHeard.address, address))
  return row
}

async function claim(address: string, from: Marks, to: Marks): Promise<boolean> {
  const claimed = await db
    .update(tradeTraderHeard)
    .set({ heardUpTo: to.orders, twapsUpTo: to.twaps, updatedAt: new Date() })
    .where(
      and(
        eq(tradeTraderHeard.address, address),
        eq(tradeTraderHeard.heardUpTo, from.orders),
        eq(tradeTraderHeard.twapsUpTo, from.twaps)
      )
    )
    .returning({ address: tradeTraderHeard.address })
  return claimed.length > 0
}

/** Every wallet copied, with which copies follow it. Resuming one moves its start. */
async function copiedTraders(): Promise<Map<string, string>> {
  const rows = await db
    .select({ address: tradeCopies.traderAddress, id: tradeCopies.id, from: tradeCopies.heardFrom })
    .from(tradeCopies)
    .where(and(followsTheTrader, isNotNull(tradeCopies.traderAddress)))
    .orderBy(tradeCopies.id)
  const copied = new Map<string, string>()
  for (const { address, id, from } of rows) {
    if (address) copied.set(address, `${copied.get(address) ?? ""} ${id}:${from}`)
  }
  return copied
}

type FollowingCopy = {
  copy: CopyRow
  /** The trader, as the Journal names them. */
  trader: string
  /** The last trade acted on, coin by coin. */
  counted: Map<string, number>
}

async function copiesFollowing(address: string): Promise<FollowingCopy[]> {
  const rows = await db
    .select({ copy: tradeCopies, name: tradeTraderListings.name })
    .from(tradeCopies)
    .leftJoin(
      tradeTraderListings,
      eq(tradeTraderListings.address, tradeCopies.traderAddress)
    )
    .where(
      and(eq(tradeCopies.traderAddress, address), followsTheTrader)
    )
  if (rows.length === 0) return []
  const legs = await db
    .select({ copyId: tradeCopyLegs.copyId, marketKey: tradeCopyLegs.marketKey, at: tradeCopyLegs.lastMoveAt })
    .from(tradeCopyLegs)
    .where(inArray(tradeCopyLegs.copyId, rows.map(({ copy }) => copy.id)))
  return rows.map(({ copy, name }) => ({
    copy,
    trader: traderName({ address, name }),
    counted: new Map(
      legs.flatMap((leg) => (leg.copyId === copy.id && leg.at !== null ? [[leg.marketKey, leg.at] as const] : []))
    ),
  }))
}

/** Writes how the listening goes, for Copy trade's left ⋮. */
async function sayState(hearing: Hearing, now: number): Promise<void> {
  hearing.saidAt = now
  const feed = tradesFeedState()
  const cpu = process.cpuUsage(hearing.cpu)
  hearing.memoryMb = Math.max(
    hearing.memoryMb,
    process.memoryUsage().rss / 1024 / 1024
  )
  const elapsedMs = Math.max(1, now - hearing.startedAt)
  await saveListenState({
    at: now,
    startedAt: hearing.startedAt,
    openSince: feed.openSince,
    heardAt: feed.heardAt || null,
    coins: feed.coins,
    unheard: feed.unheard,
    trades: feed.trades,
    busiestSecond: feed.busiestSecond,
    drops: hearing.drops,
    copied: hearing.copied.size,
    followed: hearing.followed.size,
    cpuPercent: ((cpu.user + cpu.system) / 1_000 / elapsedMs) * 100,
    memoryMb: Math.round(hearing.memoryMb),
    problem: feed.problem,
  })
}
