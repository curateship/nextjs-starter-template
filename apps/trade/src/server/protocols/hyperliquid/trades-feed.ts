import * as sdk from "@nktkas/hyperliquid"
import { z } from "zod"

import type { HeardPiece } from "@/lib/copy-trade/trader-moves"
import { num } from "@/lib/protocols/hyperliquid/translate"
import { reconnectDelay } from "@/lib/protocols/timing"
import { fetchHyperliquidMarkets } from "@/server/protocols/hyperliquid/markets"
import { hostOf } from "@/server/protocols/hyperliquid/trader-reads"

/**
 * Every trade on Hyperliquid, on its main market and on the ones other groups
 * host there, as it happens, with only the ones of the wallets asked for passed
 * on.
 *
 * **Why every coin.** Hyperliquid lets one server listen to ten wallets by
 * name. The public trades of a coin carry both wallets of every trade, and one
 * connection may listen to 1,000 coins, so listening to all of them hears any
 * number of wallets.
 *
 * **What it costs.** Nothing out of the 1,200 a minute. Measured on 31 Dec 2026
 * for 50 seconds on the main market: 177 coins, 44 trades a second, 161 in the
 * busiest second, under 1% of one processor core and 0.35 seconds from trade to
 * here. With the hosted markets there are 397 coins (1 Jan 2027).
 *
 * **It has a line of its own.** The shared one carries the fills of this
 * account's real orders, and a burst of strangers' trades must not hold those
 * up.
 *
 * **Health is judged by the trades.** Coins trade all day, so ten quiet seconds
 * are an outage whatever the socket says. The line is then rebuilt, and
 * `onLine` tells the caller there was a gap to cover.
 *
 * Public market data only. A coin listed after the line opened is heard from
 * the next time it opens.
 */
const NETWORK = "mainnet"
const STALE_AFTER_MS = 10_000
const WATCHDOG_EVERY_MS = 3_000
const STEADY_AFTER_MS = 30_000
/** A new line repeats the last 30 trades of every coin before the new ones. */
const REPEATS_FOR_MS = 5_000
/** A hosted market that was refused is asked for again this often. It costs no request. */
const ASK_AGAIN_MS = 30_000

const tradeSchema = z.object({
  coin: z.string(),
  side: z.enum(["B", "A"]),
  px: z.string(),
  sz: z.string(),
  time: z.number(),
  tid: z.union([z.number(), z.string()]),
  users: z.tuple([z.string(), z.string()]),
})

export type TradesListener = {
  /** The wallets to pass on, in lower case. Asked on every trade. */
  wants: (address: string) => boolean
  onPiece: (piece: HeardPiece) => void
  /** The line opened, for the first time or after it dropped. */
  onLine: () => void
  /** The line dropped. Pieces until the next `onLine` are old ones repeated. */
  onDrop: () => void
}

export type TradesFeedState = {
  /** When the line opened, or null while it is down. */
  openSince: number | null
  /** When any trade was last heard, or 0. */
  heardAt: number
  coins: number
  /** Hosted markets that were refused, and are being asked for again. */
  unheard: number
  /** The groups whose markets are heard, "" being the main one. */
  hosts: string[]
  /** New trades heard since the feed was switched on, and the most in one second. */
  trades: number
  busiestSecond: number
  /** What stopped the last try, or null. */
  problem: string | null
}

type Hub = Omit<TradesFeedState, "coins" | "unheard" | "hosts"> & {
  listening: string[]
  refused: string[]
  askedAt: number
  listener: TradesListener | null
  generation: number
  transport: sdk.WebSocketTransport | null
  watchdog: ReturnType<typeof setInterval> | null
  reconnectAt: number
  attempts: number
  connecting: boolean
  second: number
  inSecond: number
}

// On `globalThis`, as `live-prices.ts` keeps its own: the dev server reloads
// modules in place and would leave the old socket open behind the new one.
const scope = globalThis as { __tradeEveryCoinHub?: Hub }

const hub = (): Hub =>
  (scope.__tradeEveryCoinHub ??= {
    listener: null,
    generation: 0,
    transport: null,
    watchdog: null,
    reconnectAt: 0,
    attempts: 0,
    connecting: false,
    openSince: null,
    heardAt: 0,
    listening: [],
    refused: [],
    askedAt: 0,
    trades: 0,
    busiestSecond: 0,
    second: 0,
    inSecond: 0,
    problem: null,
  })

export function tradesFeedState(): TradesFeedState {
  const { openSince, heardAt, listening, refused, trades, busiestSecond, problem } = hub()
  const hosts = [...new Set(["", ...listening.map(hostOf)])]
  return { openSince, heardAt, coins: listening.length, unheard: refused.length, hosts, trades, busiestSecond, problem }
}

/** Opens the line, or hands an open one to this listener. Safe to repeat. */
export function listenToEveryTrade(listener: TradesListener): void {
  const now = hub()
  now.listener = listener
  if (now.watchdog) return
  now.trades = 0
  now.busiestSecond = 0
  now.watchdog = setInterval(() => {
    if (now.connecting) return
    if (now.reconnectAt > 0) {
      if (Date.now() >= now.reconnectAt) void open(now)
      return
    }
    if (Date.now() - now.heardAt > STALE_AFTER_MS) {
      dropped(now, "Hyperliquid's trades went quiet.")
    } else if (now.refused.length > 0 && Date.now() - now.askedAt > ASK_AGAIN_MS) {
      void askAgain(now)
    }
  }, WATCHDOG_EVERY_MS)
  // Never a reason to hold the process open on its own.
  now.watchdog.unref?.()
  void open(now)
}

/** Closes the line for good, until something listens again. */
export function stopListeningToTrades(): void {
  const now = hub()
  now.generation += 1
  if (now.watchdog) clearInterval(now.watchdog)
  now.transport?.close()
  scope.__tradeEveryCoinHub = undefined
}

function dropped(now: Hub, problem: string): void {
  if (now.openSince) now.listener?.onDrop()
  now.generation += 1
  now.transport?.close()
  now.transport = null
  now.openSince = null
  now.problem = problem
  now.reconnectAt = Date.now() + reconnectDelay(now.attempts)
  now.attempts += 1
}

/** A hosted market's trades arrive at the main market's listener with all the others. */
const heardAlready = () => undefined

/**
 * Asks for the trades of these markets. A hosted one that is refused never
 * takes the rest down: it is left in `refused`, for `askAgain`.
 */
async function askFor(
  now: Hub,
  transport: sdk.WebSocketTransport,
  coins: readonly string[],
  current: () => boolean
): Promise<void> {
  // One listener for every coin. The SDK's own `trades` adds one per coin,
  // and each of them would look at every message. It hangs on the main
  // market's coins, because the SDK takes a listener away for good when one of
  // its markets is refused, and a refused hosted one may not silence the rest.
  const heard = (event: CustomEvent<unknown>) => {
    if (current()) hear(now, event.detail)
  }
  now.askedAt = Date.now()
  const taken: string[] = []
  const refused: string[] = []
  let why: unknown = null
  await Promise.all(
    coins.map(async (coin) => {
      try {
        await transport.subscribe("trades", { type: "trades", coin }, hostOf(coin) ? heardAlready : heard, {
          onError: () => {
            if (current()) dropped(now, "The line to Hyperliquid closed.")
          },
        })
        taken.push(coin)
      } catch (error) {
        if (!hostOf(coin)) throw error
        refused.push(coin)
        why = error
      }
    })
  )
  if (!current()) return
  now.listening.push(...taken)
  now.refused = refused
  if (refused.length > 0) {
    console.warn(`Copy trade hears nothing on ${refused.length} hosted markets yet`, why)
  }
}

/** The markets refused before. One that is heard now had a gap, so it counts as a new line. */
async function askAgain(now: Hub): Promise<void> {
  const { transport, generation, refused } = now
  if (!transport) return
  const current = () => generation === now.generation
  await askFor(now, transport, refused, current)
  if (current() && now.refused.length < refused.length) now.listener?.onLine()
}

async function open(now: Hub): Promise<void> {
  now.connecting = true
  now.reconnectAt = 0
  const generation = (now.generation += 1)
  const current = () => generation === now.generation
  try {
    const { rows } = await fetchHyperliquidMarkets(NETWORK)
    const coins = rows.map((row) => row.marketId)
    if (!current()) return
    // A closed line is rebuilt here rather than by the SDK, so that every
    // time it was down is a gap somebody covers.
    const transport = new sdk.WebSocketTransport({ resubscribe: false })
    now.transport = transport
    now.listening = []
    await askFor(now, transport, coins, current)
    if (!current()) return
    now.openSince = Date.now()
    now.heardAt = Date.now()
    now.problem = null
    now.listener?.onLine()
  } catch (error) {
    if (current()) {
      dropped(now, error instanceof Error ? error.message : String(error))
    }
  } finally {
    now.connecting = false
  }
}

/** One message: a coin's trades in one block. */
function hear(now: Hub, message: unknown): void {
  if (!Array.isArray(message)) return
  now.heardAt = Date.now()
  if (now.attempts > 0 && now.openSince && now.heardAt - now.openSince > STEADY_AFTER_MS) {
    now.attempts = 0
  }
  if (now.openSince && now.heardAt - now.openSince > REPEATS_FOR_MS) {
    now.trades += message.length
    const second = Math.floor(now.heardAt / 1_000)
    now.inSecond = second === now.second ? now.inSecond + message.length : message.length
    now.second = second
    now.busiestSecond = Math.max(now.busiestSecond, now.inSecond)
  }
  const { listener } = now
  if (!listener) return
  for (const row of message) {
    for (const piece of piecesOf(row, listener.wants)) {
      try {
        listener.onPiece(piece)
      } catch (error) {
        console.error("Copy trade's listener failed on a trade", error)
      }
    }
  }
}

/** A trade as the wanted wallets in it saw it: none, one, or both sides. */
function piecesOf(
  row: unknown,
  wants: (address: string) => boolean
): HeardPiece[] {
  // Nearly every trade is between two strangers, so the cheap question goes
  // first and the careful reading only follows a yes.
  const users = (row as { users?: unknown } | null)?.users
  if (!Array.isArray(users)) return []
  const wanted = users.map(
    (user) => typeof user === "string" && wants(user.toLowerCase())
  )
  if (!wanted.includes(true)) return []
  const parsed = tradeSchema.safeParse(row)
  if (!parsed.success) return []
  const trade = parsed.data
  const px = num(trade.px)
  const sz = num(trade.sz)
  const [buyer, seller] = trade.users.map((user) => user.toLowerCase())
  // A wallet trading with itself holds what it held before.
  if (px === null || sz === null || buyer === seller) return []
  const piece = (address: string, side: "buy" | "sell"): HeardPiece => ({
    address,
    marketId: trade.coin,
    side,
    px,
    sz,
    at: trade.time,
    fillId: String(trade.tid),
  })
  return [
    ...(wanted[0] ? [piece(buyer, "buy")] : []),
    ...(wanted[1] ? [piece(seller, "sell")] : []),
  ]
}
