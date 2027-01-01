import { and, desc, eq, gt, inArray, isNotNull, lt } from "drizzle-orm"

import { traderHref } from "@/lib/copy-trade/copy-trade-search"
import {
  followPiece,
  moveWords,
  type HeardPiece,
  type LatestMove,
  type OpenOrClose,
  type WatchedPosition,
} from "@/lib/copy-trade/trader-moves"
import { traderName } from "@/lib/copy-trade/trader-names"
import {
  hostOf,
  isTraderReadRefused,
  READ_COST,
  readTraderHoldings,
} from "@/server/protocols/hyperliquid/trader-reads"
import { askHyperliquid } from "@/server/trade/copy-trade/read-allowance"
import { db } from "@/server/trade/db"
import { recordEngineError } from "@/server/trade/engine-errors"
import { writeTradeNotice } from "@/server/trade/notices"
import {
  tradeTraderListings,
  tradeTraderMarks,
  tradeTraderMoves,
} from "@/server/trade/schema"

/**
 * The bell for followed traders: one notice when they open a position from
 * nothing and one when it closes. Adding and trimming say nothing.
 *
 * What they hold is asked once, when following starts, and after that every
 * trade heard is added on top. So a trader's trades cost no reads at all.
 *
 * Each group that hosts its own markets is a question of its own, and is kept
 * apart. A trade on one that has not answered yet waits for its answer, because
 * without it a piece sold off an old long would read as a short being opened.
 */

/** A trade heard later than this makes no notice: it is not news any more. */
const NEWS_MS = 15 * 60_000
/** Longer than this without a line, and what changed meanwhile is not told. */
const SHORT_GAP_MS = 10 * 60_000
const READ_WAIT_MS = 5 * 60_000
const MOVES_KEPT_MS = 31 * 86_400_000

/** What one trader holds with one group, "" being the main market. */
type Followed = {
  held: Map<string, WatchedPosition> | null
  /** When that was asked. A trade from before it is already counted. */
  heldAt: number
  /** Heard while the first read was out. */
  early: HeardPiece[]
  /** What was held when the line dropped, to compare with after. */
  before: Map<string, WatchedPosition> | null
  droppedAt: number
  loading: boolean
}

export class FollowedTraders {
  private readonly traders = new Map<string, Map<string, Followed>>()
  private hosts: readonly string[] = [""]
  /** Notices go out one after another, in the order the trades were heard. */
  private saying: Promise<void> = Promise.resolve()

  has(address: string): boolean {
    return this.traders.has(address)
  }

  get size(): number {
    return this.traders.size
  }

  /** Follows exactly these from now on. */
  set(addresses: ReadonlySet<string>): void {
    for (const address of this.traders.keys()) {
      if (!addresses.has(address)) this.traders.delete(address)
    }
    for (const address of addresses) {
      if (!this.traders.has(address)) this.traders.set(address, new Map())
    }
    this.listenTo(this.hosts)
  }

  /** The groups whose trades are heard, as the line says when it opens. */
  listenTo(hosts: readonly string[]): void {
    this.hosts = hosts
    for (const groups of this.traders.values()) {
      for (const host of hosts) {
        if (groups.has(host)) continue
        groups.set(host, { held: null, heldAt: 0, early: [], before: null, droppedAt: 0, loading: false })
      }
    }
  }

  /** Asks what each trader holds, where it is not known. Safe to repeat. */
  load(): void {
    for (const [address, groups] of this.traders) {
      for (const [host, group] of groups) {
        if (group.held || group.loading) continue
        group.loading = true
        void this.loadOne(address, host, group)
          .catch((error) =>
            recordEngineError(
              "copy-trade",
              `Reading what followed trader ${address} holds${host ? ` on ${host}` : ""} failed`,
              error
            )
          )
          .finally(() => {
            group.loading = false
          })
      }
    }
  }

  private async loadOne(address: string, host: string, trader: Followed): Promise<void> {
    const { at, held } = await askHyperliquid(() => readTraderHoldings(address, host), {
      cost: READ_COST.positions,
      who: "background",
      waitMs: READ_WAIT_MS,
      isRefused: isTraderReadRefused,
    })
    const now = new Map<string, WatchedPosition>(
      [...held].map(([marketId, { szi, entryPx }]) => [
        marketId,
        { szi, entryPx, made: 0, sold: 0 },
      ])
    )
    if (trader.before && at - trader.droppedAt <= SHORT_GAP_MS) {
      for (const change of changedOver(trader.before, now)) {
        this.say(address, { ...change, at })
      }
    }
    trader.before = null
    trader.held = now
    trader.heldAt = at
    const early = trader.early
    trader.early = []
    for (const piece of early) this.hear(piece)
  }

  hear(piece: HeardPiece): void {
    const trader = this.traders.get(piece.address)?.get(hostOf(piece.marketId))
    if (!trader) return
    if (!trader.held) {
      trader.early.push(piece)
      return
    }
    if (piece.at <= trader.heldAt) return
    for (const said of followPiece(trader.held, piece)) {
      this.say(piece.address, { ...said, marketId: piece.marketId, at: piece.at })
    }
  }

  /** Trades are being missed, so what they hold has to be asked again. */
  lineDropped(droppedAt: number): void {
    for (const trader of [...this.traders.values()].flatMap((groups) => [...groups.values()])) {
      if (!trader.held) continue
      trader.before = trader.held
      trader.droppedAt = droppedAt
      trader.held = null
    }
  }

  private say(address: string, move: SaidMove): void {
    this.saying = this.saying
      .then(() => sayMove(address, move))
      .catch((error) =>
        recordEngineError("copy-trade", "Telling about a followed trader failed", error)
      )
  }

  /** For tests: everything heard so far has been written. */
  async settled(): Promise<void> {
    await this.saying
  }
}

type SaidMove = OpenOrClose & { marketId: string; at: number }

/** What opened and closed between two answers. How a close went is not known. */
function changedOver(
  before: ReadonlyMap<string, WatchedPosition>,
  after: ReadonlyMap<string, WatchedPosition>
): (OpenOrClose & { marketId: string })[] {
  const side = (position: WatchedPosition) =>
    position.szi > 0 ? ("long" as const) : ("short" as const)
  const changes: (OpenOrClose & { marketId: string })[] = []
  for (const [marketId, was] of before) {
    const now = after.get(marketId)
    if (!now || side(now) !== side(was)) {
      changes.push({ kind: "closed", direction: side(was), percent: null, marketId })
    }
  }
  for (const [marketId, now] of after) {
    const was = before.get(marketId)
    if (!was || side(now) !== side(was)) {
      changes.push({ kind: "opened", direction: side(now), percent: null, marketId })
    }
  }
  return changes
}

async function sayMove(address: string, move: SaidMove): Promise<void> {
  const [added] = await db
    .insert(tradeTraderMoves)
    .values({
      address,
      marketId: move.marketId,
      at: move.at,
      kind: move.kind,
      direction: move.direction,
      percent: move.percent,
    })
    .onConflictDoNothing()
    .returning({ at: tradeTraderMoves.at })
  if (!added || Date.now() - move.at > NEWS_MS) return
  const followers = await db
    .select({ userId: tradeTraderMarks.userId, name: tradeTraderListings.name })
    .from(tradeTraderMarks)
    .leftJoin(
      tradeTraderListings,
      eq(tradeTraderListings.address, tradeTraderMarks.address)
    )
    .where(
      and(
        eq(tradeTraderMarks.address, address),
        isNotNull(tradeTraderMarks.followingSince)
      )
    )
  for (const { userId, name } of followers) {
    const title = moveWords(traderName({ address, name }), move)
    await writeTradeNotice({
      userId,
      title,
      body: `${title}. You follow this trader in Copy trade.`,
      level: "info",
      headline: title,
      kind: move.kind === "opened" ? "entered" : "exited",
      href: traderHref(address),
      noticeKey: `trader-move:${address}:${move.marketId}:${move.kind}:${move.at}`,
    })
  }
}

/** Every wallet somebody follows. */
export async function followedAddresses(): Promise<Set<string>> {
  const rows = await db
    .selectDistinct({ address: tradeTraderMarks.address })
    .from(tradeTraderMarks)
    .where(isNotNull(tradeTraderMarks.followingSince))
  return new Set(rows.map((row) => row.address))
}

/** Opens and closes older than a month go. */
export async function forgetOldMoves(now = Date.now()): Promise<void> {
  await db.delete(tradeTraderMoves).where(lt(tradeTraderMoves.at, now - MOVES_KEPT_MS))
}

/** The newest opens and closes of the traders this account follows. */
export async function loadLatestMoves(
  userId: string,
  limit: number
): Promise<LatestMove[]> {
  const { address, marketId, at, kind, direction, percent } = tradeTraderMoves
  const mine = db
    .select({ address: tradeTraderMarks.address })
    .from(tradeTraderMarks)
    .where(
      and(
        eq(tradeTraderMarks.userId, userId),
        isNotNull(tradeTraderMarks.followingSince)
      )
    )
  return await db
    .select({
      address,
      name: tradeTraderListings.name,
      marketId,
      at,
      kind,
      direction,
      percent,
    })
    .from(tradeTraderMoves)
    .leftJoin(tradeTraderListings, eq(tradeTraderListings.address, address))
    .where(and(inArray(address, mine), gt(at, Date.now() - MOVES_KEPT_MS)))
    .orderBy(desc(at))
    .limit(limit)
}
