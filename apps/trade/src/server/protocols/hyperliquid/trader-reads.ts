import { z } from "zod"

import {
  joinHistories,
  type AccountPoint,
} from "@/lib/copy-trade/account-history"
import type { TraderFill } from "@/lib/copy-trade/round-trips"
import type { HeardFill } from "@/lib/copy-trade/trader-moves"
import type { TraderPosition } from "@/lib/copy-trade/warning-signs"
import { marketKey, type MarketKey } from "@/lib/protocols/contracts"
import { num } from "@/lib/protocols/hyperliquid/translate"
import { isRateLimit } from "@/lib/trade/flow-waiting"
import { infoClient } from "@/server/protocols/hyperliquid/client"
import { fillSchema, readHyperliquidFill } from "@/server/protocols/hyperliquid/fill"

/**
 * What Copy trade asks Hyperliquid about a wallet it does not own: its account
 * history, its buys and sells, what kind of wallet it is and what it holds.
 *
 * **Each answer says what it cost.** Hyperliquid allows one server 1,200 a
 * minute and real trading shares it, so whoever asks here first takes the
 * cost out of Copy trade's own small part of it
 * (`src/server/trade/copy-trade/read-allowance.ts`). The costs are Hyperliquid's
 * published ones, and the page of trades was measured on 31 Dec 2026: 14 full
 * pages in 14 seconds before it refused one, about 110 each.
 *
 * Mainnet only. A test network has no traders worth copying.
 */

/** What each question costs out of Hyperliquid's 1,200 a minute. */
export const READ_COST = {
  history: 20,
  linkedWallets: 20,
  kind: 60,
  positions: 2,
  /** A page of trades: 20, and one more for every 20 rows that come back. */
  fillsPage: 120,
  /** Up to 1,200 candles: 20, and one more for every 60. */
  candles: 40,
} as const

export const fillsPageCost = (rows: number) => 20 + Math.ceil(rows / 20)

/** Hyperliquid answers one question about trades with at most this many rows. */
export const FILLS_PER_PAGE = 2_000

const NETWORK = "mainnet"
const client = () => infoClient(NETWORK)

/** The app's own name for a coin a trader traded. */
export const traderMarketKey = (marketId: string): MarketKey =>
  marketKey({ protocol: "hyperliquid", network: NETWORK, marketId })

const wallet = (address: string) => address.toLowerCase() as `0x${string}`

const line = z.array(z.tuple([z.number(), z.string()]))
const historySchema = z.array(
  z.tuple([
    z.string(),
    z.object({
      accountValueHistory: line,
      pnlHistory: line,
      vlm: z.string(),
    }),
  ])
)

export type TraderHistory = {
  /**
   * The account's worth and what it had made, oldest first: a point every
   * week or two at the start, one or two a day over the last month, and one
   * every few hours over the last week.
   */
  line: AccountPoint[]
  /** Dollars traded in the month, for this wallet alone. */
  monthVolume: number
  /** Dollars traded since the account began, for this wallet alone. */
  allVolume: number
  accountValue: number
  allPnl: number
  monthPnl: number
  /** The wallet's first day on Hyperliquid, or null when it has none. */
  firstDay: number | null
}

/** The two lines as one: Hyperliquid sends them with the same moments. */
function pointsOf(period: {
  accountValueHistory: [number, string][]
  pnlHistory: [number, string][]
}): AccountPoint[] {
  const made = new Map(period.pnlHistory)
  const points: AccountPoint[] = []
  for (const [at, value] of period.accountValueHistory) {
    const worth = num(value)
    const total = num(made.get(at) ?? "")
    if (worth !== null && total !== null) points.push({ at, value: worth, made: total })
  }
  return points
}

export async function readTraderHistory(address: string): Promise<TraderHistory> {
  const answer = new Map(
    historySchema.parse(await client().portfolio({ user: wallet(address) }))
  )
  const allTime = answer.get("allTime")
  const month = answer.get("month")
  const week = answer.get("week")
  if (!allTime || !month || !week) {
    throw new Error("Hyperliquid's account history is missing one of its lines.")
  }
  const allPoints = pointsOf(allTime)
  const monthPoints = pointsOf(month)
  const line = joinHistories(joinHistories(allPoints, monthPoints), pointsOf(week))
  return {
    line,
    monthVolume: num(month.vlm) ?? 0,
    allVolume: num(allTime.vlm) ?? 0,
    accountValue: line.at(-1)?.value ?? 0,
    allPnl: allPoints.at(-1)?.made ?? 0,
    monthPnl: monthPoints.at(-1)?.made ?? 0,
    firstDay: allPoints[0]?.at ?? null,
  }
}

export type FillsPage = {
  fills: TraderFill[]
  /** Rows as they came, readable or not. It is what the page cost. */
  rows: number
  /** The oldest row's time, to ask the next page up to. Null when empty. */
  oldest: number | null
}

/** Coins held outright, such as `@107` and `PURR/USDC`, rather than a position. */
const isSpot = (coin: string) => coin.startsWith("@") || coin.includes("/")

/**
 * One page of a wallet's buys and sells, newest first.
 *
 * **Pieces of one order are asked for as one row** (`aggregateByTime`). It
 * halves the cost and goes back further: one busy wallet's last 10,000 pieces
 * covered 65 days, and folded they covered 140. Checked on four wallets, the
 * finished trades and the money came out the same to the cent.
 *
 * **Spot is left out.** A coin bought outright is charged its fee in that
 * coin and can be paid in or sent away, so it never has a clean start and end
 * to count as a trade, and a copy could not follow it.
 */
export async function readTraderFillsPage(
  address: string,
  { from, to }: { from: number; to?: number }
): Promise<FillsPage> {
  const rows = await client().userFillsByTime({
    user: wallet(address),
    startTime: from,
    ...(to === undefined ? {} : { endTime: to }),
    reversed: true,
    aggregateByTime: true,
  })
  const fills: TraderFill[] = []
  let oldest: number | null = null
  for (const row of rows) {
    oldest = oldest === null ? row.time : Math.min(oldest, row.time)
    const fill = readTraderFill(row, address)
    if (fill) fills.push(fill)
  }
  return { fills, rows: rows.length, oldest }
}

const traderFillSchema = fillSchema.extend({ startPosition: z.string() })

/** One perps row, or null for a spot row or one Trade cannot read. */
export function readTraderFill(row: unknown, address: string): TraderFill | null {
  const parsed = traderFillSchema.safeParse(row)
  if (!parsed.success || isSpot(parsed.data.coin)) return null
  const fill = readHyperliquidFill(parsed.data, address)
  const heldBefore = num(parsed.data.startPosition)
  return fill && heldBefore !== null ? { ...fill, heldBefore } : null
}

const twapPieceSchema = z.object({ fill: z.unknown(), twapId: z.number() })

/**
 * One piece of a TWAP, an order Hyperliquid splits up over hours. It sends a
 * small order every 30 seconds, and to the person who placed it that is one
 * order, so every piece carries the TWAP's id in place of its own order's.
 */
export function readTwapFill(row: unknown, address: string): TraderFill | null {
  const parsed = twapPieceSchema.safeParse(row)
  const fill = parsed.success ? readTraderFill(parsed.data.fill, address) : null
  return parsed.success && fill
    ? { ...fill, orderId: `twap:${parsed.data.twapId}` }
    : null
}

const heard = (fill: TraderFill | null): HeardFill | null =>
  fill && {
    ...fill,
    orderKey: fill.orderId,
  }

export type TwapPage = { fills: TraderFill[]; rows: number; oldest: number | null; newest: number | null }

function twapPage(address: string, rows: readonly { fill: { time: number } }[]): TwapPage {
  const times = rows.map((row) => row.fill.time)
  return {
    fills: rows.map((row) => readTwapFill(row, address)).filter((fill) => fill !== null),
    rows: rows.length,
    oldest: times.length > 0 ? Math.min(...times) : null,
    newest: times.length > 0 ? Math.max(...times) : null,
  }
}

/**
 * A page of what a wallet's TWAPs bought and sold, oldest first.
 *
 * **Hyperliquid leaves these out of a wallet's ordinary trades** and gives no
 * sign of it. Measured on 31 Dec 2026: 4 of 14 ranked wallets had used one in
 * the last 90 days, and one of them read as $6,400 up on trades that had lost
 * $1,566. This question always answers from the start of the time asked for,
 * piece by piece, whatever else it is told.
 */
export async function readTwapPage(address: string, since: number): Promise<TwapPage> {
  return twapPage(
    address,
    await client().userTwapSliceFillsByTime({ user: wallet(address), startTime: since })
  )
}

/** The newest 2,000 pieces, for a wallet with more of them than is worth reading. */
export async function readNewestTwaps(address: string): Promise<TwapPage> {
  return twapPage(address, await client().userTwapSliceFills({ user: wallet(address) }))
}

export type HeardPage = { fills: HeardFill[]; rows: number; newest: number | null }

/**
 * What a copied wallet did since a moment, oldest first, piece by piece. Its
 * TWAPs are a question of their own (`readTwapsSince`).
 *
 * Not folded into orders the way `readTraderFillsPage` asks for them: a piece
 * here has to carry the same id the public feed gave it, because that is how
 * the listener knows this answer already holds everything it heard.
 */
export async function readFillsSince(
  address: string,
  since: number
): Promise<HeardPage> {
  const rows = await client().userFillsByTime({
    user: wallet(address),
    startTime: since,
  })
  return {
    fills: rows.map((row) => heard(readTraderFill(row, address))).filter((fill) => fill !== null),
    rows: rows.length,
    newest: rows.reduce<number | null>(
      (latest, row) => Math.max(latest ?? 0, row.time),
      null
    ),
  }
}

/** The same, of the pieces its TWAPs filled. */
export async function readTwapsSince(address: string, since: number): Promise<HeardPage> {
  const { fills, rows, newest } = await readTwapPage(address, since)
  return { fills: fills.map(heard).filter((fill) => fill !== null), rows, newest }
}

/** One holding of a wallet, as the listener follows it. */
export type TraderHolding = { szi: number; entryPx: number; leverage: number }

/** What a wallet holds with one group, and the moment that was true. */
export type TraderHoldings = { at: number; held: Map<string, TraderHolding> }

/**
 * What a wallet holds on the main market, or with one group that hosts its
 * own, and the moment that was true, so trades heard after it can be counted
 * on top. It costs 2.
 */
export async function readTraderHoldings(address: string, host = ""): Promise<TraderHoldings> {
  const state = z
    .object({ assetPositions: z.array(z.unknown()), time: z.number() })
    .parse(await client().clearinghouseState({ user: wallet(address), ...(host ? { dex: host } : {}) }))
  const held = new Map<string, TraderHolding>()
  for (const row of state.assetPositions) {
    const { position } = positionSchema.parse(row)
    const szi = num(position.szi)
    if (szi === 0) continue
    const entryPx = num(position.entryPx ?? "")
    // Left out, it would read as sold, and a copy would sell after it.
    if (szi === null || !entryPx) throw new Error(`Hyperliquid's ${position.coin} position could not be read`)
    held.set(position.coin, { szi, entryPx, leverage: position.leverage.value })
  }
  return { at: state.time, held }
}

/** What a wallet is, as Hyperliquid sees it. */
export type TraderKind =
  | { kind: "wallet" }
  | { kind: "vault" }
  | { kind: "linked"; master: string }
  | { kind: "missing" }

const kindSchema = z.union([
  z.object({ role: z.enum(["user", "vault", "missing"]) }),
  z.object({ role: z.literal("agent"), data: z.object({ user: z.string() }) }),
  z.object({
    role: z.literal("subAccount"),
    data: z.object({ master: z.string() }),
  }),
])

export async function readTraderKind(address: string): Promise<TraderKind> {
  const answer = kindSchema.parse(await client().userRole({ user: wallet(address) }))
  switch (answer.role) {
    case "vault":
      return { kind: "vault" }
    case "subAccount":
      return { kind: "linked", master: answer.data.master.toLowerCase() }
    // A key that signs for a wallet holds nothing and trades nothing itself.
    case "agent":
    case "missing":
      return { kind: "missing" }
    case "user":
      return { kind: "wallet" }
  }
}

const linkedSchema = z
  .array(
    z.object({
      subAccountUser: z.string().regex(/^0x[0-9a-fA-F]{40}$/),
      clearinghouseState: z.object({
        marginSummary: z.object({ accountValue: z.string() }),
      }),
    })
  )
  .nullable()

/** The wallets linked under this one, the one holding the most first. */
export async function readLinkedWallets(address: string): Promise<string[]> {
  const answer = linkedSchema.parse(
    await client().subAccounts({ user: wallet(address) })
  )
  return (answer ?? [])
    .map((one) => ({
      address: one.subAccountUser.toLowerCase(),
      worth: num(one.clearinghouseState.marginSummary.accountValue) ?? 0,
    }))
    .sort((left, right) => right.worth - left.worth)
    .map((one) => one.address)
}

const positionSchema = z.object({
  position: z.object({
    coin: z.string(),
    szi: z.string(),
    entryPx: z.string().nullish(),
    positionValue: z.string(),
    liquidationPx: z.string().nullish(),
    leverage: z.object({ value: z.number() }),
  }),
})

/** One position row as the panel shows it, or null when nothing is held. */
export function readTraderPosition(row: unknown): TraderPosition | null {
  const parsed = positionSchema.safeParse(row)
  if (!parsed.success) return null
  const { position } = parsed.data
  const held = num(position.szi)
  const usd = num(position.positionValue)
  if (held === null || held === 0 || usd === null) return null
  const now = usd / Math.abs(held)
  const entry = num(position.entryPx ?? "")
  const liquidation = num(position.liquidationPx ?? "")
  const long = held > 0
  return {
    marketId: position.coin,
    direction: long ? "long" : "short",
    leverage: position.leverage.value,
    usd,
    percent: entry ? (long ? now / entry - 1 : 1 - now / entry) * 100 : null,
    // A price of nought means the position cannot be liquidated.
    liquidationPercent:
      liquidation && liquidation > 0 && now > 0
        ? Math.max(0, (long ? 1 - liquidation / now : liquidation / now - 1) * 100)
        : null,
  }
}

/** The group hosting a coin's market, or "" for the main one. */
export const hostOf = (marketId: string) =>
  marketId.includes(":") ? marketId.slice(0, marketId.indexOf(":")) : ""

/**
 * What a wallet holds now on the main market, or on the market of one group
 * that hosts its own, biggest first. Each is a question by itself.
 */
export async function readTraderPositions(address: string, host = ""): Promise<TraderPosition[]> {
  const state = z
    .object({ assetPositions: z.array(z.unknown()) })
    .parse(await client().clearinghouseState({ user: wallet(address), ...(host ? { dex: host } : {}) }))
  return state.assetPositions
    .map(readTraderPosition)
    .filter((position) => position !== null)
    .sort((left, right) => right.usd - left.usd)
}

/** Hyperliquid said "too many requests", rather than something being wrong. */
export function isTraderReadRefused(error: unknown): boolean {
  return isRateLimit(error instanceof Error ? error.message : String(error))
}
