import { randomUUID } from "node:crypto"
import { and, count, desc, eq, gte, inArray, isNotNull, ne, sql } from "drizzle-orm"

import {
  hadYouCopied,
  middle,
  scoreCopy,
  type CopiedTrade,
  type CopyFill,
  type CopyListRow,
  type CopyWallet,
  type HadYouCopied,
  type SkippedTrade,
} from "@/lib/copy-trade/copies"
import { COPY_DEFAULTS, type CopyDefaults } from "@/lib/copy-trade/copy-defaults"
import { hearingNow, type Hearing } from "@/lib/copy-trade/listen-state"
import { traderName } from "@/lib/copy-trade/trader-names"
import { marketSymbol, parseMarketKey } from "@/lib/protocols/contracts"
import {
  COPY_DOLLARS_MIN,
  copyPauseWords,
  copySettingsProblem,
  type CopySettings,
} from "@/lib/trade/copy/copy-rules"
import { dayKeyOf, dayStart } from "@/lib/trade/pnl/periods"
import type { TradeWallet } from "@/lib/trade/wallets"
import { loadRawMarketCatalog } from "@/server/protocols/market-catalog"
import {
  pauseRealCopies,
  whyCopierCannotTrade,
  type CopyRow,
} from "@/server/trade/copy-engine"
import { realMoneyCopying, setRealMoneyCopying } from "@/server/trade/copy-ledger"
import { whyOutOfWinners } from "@/server/trade/copy-trade/list"
import { loadCopyDefaults, loadListening } from "@/server/trade/copy-trade/settings"
import { db } from "@/server/trade/db"
import {
  tradeCopies,
  tradeCopyConsents,
  tradeCopyFills,
  tradeCopyLegs,
  tradeCopyNotes,
  tradeTraderHeard,
  tradeTraderListings,
  tradeTraderRecords,
  tradeTraderTrades,
  tradeWallets,
} from "@/server/trade/schema"
import { createWallet, findWallet, listWallets } from "@/server/trade/wallets"

/**
 * Copies of Hyperliquid addresses, as an admin starts, changes and stops
 * them. What a copy does when the trader trades is `copy-engine.ts`, and how
 * Trade hears of it is `hear.ts`.
 *
 * There is no fee on any of them.
 */

const VENUE = "hyperliquid" as const
const PRACTICE_WALLET = "Copy practice"
const PRACTICE_MONEY = 10_000
const DAY_MS = 86_400_000

export const COPY_ERRORS = {
  already: "This trader is already copied into that wallet.",
  gone: "That copy has already stopped.",
  wallet: "That wallet is not yours or no longer exists.",
  consent: "Read and accept the note about copying before your first copy.",
  itself: "That is the trader's own wallet. Copy into another one.",
  keepsWallet: "A copy keeps its wallet. Stop it and start a new one to use another wallet.",
  coinsUnread: "Hyperliquid's list of coins could not be read. Try again in a minute.",
} as const

/** A refusal whose sentence the screen shows as it is. */
const refuse = (sentence: string, cause?: unknown) => new Error(`COPY_INPUT:${sentence}`, { cause })

const nameOf = (address: string, name: string | null | undefined) =>
  traderName({ address, name: name ?? null })

// ----- What the Copy dropdown needs -------------------------------------------

function walletRefusal(wallet: TradeWallet, realMoney: boolean): string | null {
  if (wallet.status !== "active") return "This wallet is switched off."
  if (wallet.kind === "paper") return null
  if (!realMoney) {
    return "Real-money copying is off. You switch it on in Copy trade's left ⋮."
  }
  return wallet.hasKey ? null : "Save this wallet's trading key first."
}

/** The account's wallets a copy can go into: Hyperliquid's main network only. */
async function copyWallets(userId: string): Promise<CopyWallet[]> {
  const [wallets, realMoney] = await Promise.all([listWallets(userId), realMoneyCopying()])
  return wallets
    .filter((wallet) => wallet.protocol === VENUE && wallet.network === "mainnet")
    .map((wallet) => ({
      id: wallet.id,
      label: wallet.label,
      money: wallet.kind === "paper" ? ("practice" as const) : ("real" as const),
      refusal: walletRefusal(wallet, realMoney),
    }))
}

export type CopyStart = {
  wallets: CopyWallet[]
  defaults: CopyDefaults
  /** The three notes were accepted before. */
  consented: boolean
  hearing: Hearing
  /** Wallets linked to this one on Hyperliquid, which a copy does not follow. */
  linked: number
}

export async function loadCopyStart(userId: string, address: string): Promise<CopyStart> {
  const [wallets, defaults, [consent], listening, [record]] = await Promise.all([
    copyWallets(userId),
    loadCopyDefaults(),
    db
      .select({ at: tradeCopyConsents.acceptedAt })
      .from(tradeCopyConsents)
      .where(eq(tradeCopyConsents.userId, userId)),
    loadListening(),
    db
      .select({ linked: tradeTraderRecords.linkedTotal })
      .from(tradeTraderRecords)
      .where(eq(tradeTraderRecords.address, address)),
  ])
  return {
    wallets,
    defaults,
    consented: consent !== undefined,
    hearing: hearingNow(listening.listen, listening.state, Date.now()),
    linked: record?.linked ?? 0,
  }
}

export async function acceptCopyNotes(userId: string): Promise<void> {
  await db.insert(tradeCopyConsents).values({ userId }).onConflictDoNothing()
}

// ----- Starting, changing, pausing and stopping ---------------------------------

/** The columns a copy's choices are kept in. */
function choiceColumns(input: CopySettings) {
  const problem = copySettingsProblem(input)
  if (problem) throw refuse(problem.message)
  const once = (coins: string[] | null | undefined) => (coins ? [...new Set(coins)] : null)
  return {
    dollarsPerTrade: input.dollarsPerTrade,
    maxOpenUsd: input.maxOpenUsd,
    maxLeverage: input.maxLeverage,
    coins: once(input.coins),
    coinsOut: once(input.coinsOut),
    side: input.side ?? ("both" as const),
    minTraderUsd: input.minTraderUsd ?? null,
    priceAllowance: input.priceAllowance,
    lossLimitUsd: input.lossLimitUsd,
  }
}

/** A mistyped coin would never be copied, or never be left out, and nothing would say so. */
async function checkCoins({ coins, coinsOut }: Pick<CopySettings, "coins" | "coinsOut">) {
  const asked = [...(coins ?? []), ...(coinsOut ?? [])]
  if (asked.length === 0) return
  const { rows } = await loadRawMarketCatalog(VENUE, "mainnet").catch((error) => {
    throw refuse(COPY_ERRORS.coinsUnread, error)
  })
  const known = new Set(rows.map((row) => row.marketId.toLowerCase()))
  const unknown = asked.filter((coin) => !known.has(coin.toLowerCase()))
  if (unknown.length > 0) {
    throw refuse(`Hyperliquid has no coin called ${unknown.join(" or ")}. Check the spelling.`)
  }
}

const isTaken = (error: unknown) =>
  (error as { cause?: { code?: string } } | null)?.cause?.code === "23505"

async function beginCopy(
  userId: string,
  address: string,
  wallet: TradeWallet,
  settings: CopySettings
): Promise<string> {
  if (wallet.address?.toLowerCase() === address) throw refuse(COPY_ERRORS.itself)
  await checkCoins(settings)
  const id = randomUUID()
  const now = new Date()
  // From this moment, so a trade made before the engine looks is not missed.
  await db
    .insert(tradeTraderHeard)
    .values({ address, heardUpTo: now.getTime(), twapsUpTo: now.getTime() })
    .onConflictDoNothing()
  try {
    await db.insert(tradeCopies).values({
      id,
      copierUserId: userId,
      copierWalletId: wallet.id,
      traderAddress: address,
      protocol: VENUE,
      ...choiceColumns(settings),
      status: "active",
      heardFrom: now.getTime(),
      createdAt: now,
      updatedAt: now,
    })
  } catch (error) {
    if (isTaken(error)) throw refuse(COPY_ERRORS.already, error)
    throw error
  }
  return id
}

export async function startCopying(
  userId: string,
  address: string,
  settings: CopySettings
): Promise<{ id: string }> {
  const [[consent], wallet, realMoney] = await Promise.all([
    db
      .select({ at: tradeCopyConsents.acceptedAt })
      .from(tradeCopyConsents)
      .where(eq(tradeCopyConsents.userId, userId)),
    findWallet(userId, settings.walletId),
    realMoneyCopying(),
  ])
  if (!consent) throw refuse(COPY_ERRORS.consent)
  if (!wallet || wallet.protocol !== VENUE || wallet.network !== "mainnet") {
    throw refuse(COPY_ERRORS.wallet)
  }
  const refusal = walletRefusal(wallet, realMoney)
  if (refusal) throw refuse(refusal)
  return { id: await beginCopy(userId, address, wallet, settings) }
}

/**
 * Try with practice money: the default choices and a practice wallet, with
 * nothing to fill in. It uses the wallet named "Copy practice", or the first
 * practice wallet on Hyperliquid, and makes one where there is none.
 */
export async function tryWithPractice(
  userId: string,
  address: string
): Promise<{ id: string }> {
  const [wallets, defaults] = await Promise.all([listWallets(userId), loadCopyDefaults()])
  const usable = wallets.filter(
    (wallet) =>
      wallet.kind === "paper" &&
      wallet.protocol === VENUE &&
      wallet.network === "mainnet" &&
      wallet.status === "active"
  )
  const wallet =
    usable.find((one) => one.label === PRACTICE_WALLET) ??
    usable[0] ??
    (await createWallet(userId, {
      label: PRACTICE_WALLET,
      kind: "paper",
      protocol: VENUE,
      network: "mainnet",
      startingBalance: PRACTICE_MONEY,
    }))
  const id = await beginCopy(userId, address, wallet, {
    walletId: wallet.id,
    ...defaultChoices(defaults),
  })
  return { id }
}

const defaultChoices = (defaults: CopyDefaults): Omit<CopySettings, "walletId"> => ({
  dollarsPerTrade: defaults.dollarsPerTrade,
  maxOpenUsd: defaults.maxOpenUsd,
  maxLeverage: defaults.maxLeverage,
  priceAllowance: defaults.priceAllowance,
  lossLimitUsd: defaults.lossLimitUsd,
  coins: null,
})

async function ownCopy(userId: string, id: string): Promise<CopyRow & { traderAddress: string }> {
  const [copy] = await db
    .select()
    .from(tradeCopies)
    .where(
      and(
        eq(tradeCopies.id, id),
        eq(tradeCopies.copierUserId, userId),
        ne(tradeCopies.status, "stopped"),
        isNotNull(tradeCopies.traderAddress)
      )
    )
  if (!copy?.traderAddress) throw refuse(COPY_ERRORS.gone)
  return { ...copy, traderAddress: copy.traderAddress }
}

/** The next trade is bought with the new choices. Nothing open changes. */
export async function changeCopy(
  userId: string,
  id: string,
  settings: CopySettings
): Promise<void> {
  const copy = await ownCopy(userId, id)
  if (settings.walletId !== copy.copierWalletId) throw refuse(COPY_ERRORS.keepsWallet)
  await checkCoins(settings)
  await db
    .update(tradeCopies)
    .set({ ...choiceColumns(settings), updatedAt: new Date() })
    .where(eq(tradeCopies.id, copy.id))
}

/** Pausing closes nothing. Trades made while it is paused are never copied. */
export async function pauseCopying(userId: string, id: string): Promise<void> {
  const copy = await ownCopy(userId, id)
  const now = new Date()
  await db
    .update(tradeCopies)
    .set({ status: "paused", pausedReason: "you-paused", pausedAt: now, updatedAt: now })
    .where(and(eq(tradeCopies.id, copy.id), eq(tradeCopies.status, "active")))
}

/**
 * Starts a paused copy again, from this moment. What the trader sold in the
 * meantime the engine sells on its next look, from what the trader holds then.
 */
export async function resumeCopying(userId: string, id: string): Promise<void> {
  const copy = await ownCopy(userId, id)
  if (copy.status !== "paused") return
  const [[listing], wallet] = await Promise.all([
    db
      .select({ name: tradeTraderListings.name })
      .from(tradeTraderListings)
      .where(eq(tradeTraderListings.address, copy.traderAddress)),
    findWallet(userId, copy.copierWalletId),
  ])
  const stop = await whyCopierCannotTrade(copy, wallet, Date.now())
  if (stop) throw refuse(copyPauseWords(stop, nameOf(copy.traderAddress, listing?.name)))
  const now = new Date()
  await db
    .update(tradeCopies)
    .set({
      status: "active",
      pausedReason: null,
      pausedAt: null,
      heardFrom: now.getTime(),
      updatedAt: now,
    })
    .where(and(eq(tradeCopies.id, copy.id), eq(tradeCopies.status, "paused")))
}

/**
 * Stops for good. Its positions stay for you to close, or the engine closes
 * them: a leg of nothing is what it already closes for a trader who is out, and
 * it tries again until that is done.
 */
export async function stopCopying(
  userId: string,
  id: string,
  closePositions: boolean
): Promise<void> {
  const copy = await ownCopy(userId, id)
  const now = new Date()
  await db.transaction(async (tx) => {
    await tx
      .update(tradeCopies)
      .set({ status: "stopped", stoppedAt: now, updatedAt: now })
      .where(eq(tradeCopies.id, copy.id))
    const legs = eq(tradeCopyLegs.copyId, copy.id)
    await tx
      .delete(tradeCopyLegs)
      .where(closePositions ? and(legs, eq(tradeCopyLegs.waiting, true)) : legs)
    await tx
      .update(tradeCopyLegs)
      .set({ traderSz: 0, owedFrom: null, owedWaits: false, updatedAt: now })
      .where(legs)
  })
}

/** Copy trade's left ⋮, Settings. Off pauses every copy into a real wallet and closes nothing. */
export async function switchRealMoneyCopies(on: boolean): Promise<void> {
  await setRealMoneyCopying(on)
  if (!on) await pauseRealCopies()
}

// ----- The Copying table and one copy ---------------------------------------------

const settingsOf = (copy: CopyRow): CopySettings => ({
  walletId: copy.copierWalletId,
  dollarsPerTrade: copy.dollarsPerTrade,
  maxOpenUsd: copy.maxOpenUsd,
  maxLeverage: copy.maxLeverage,
  coins: copy.coins,
  coinsOut: copy.coinsOut,
  side: copy.side,
  minTraderUsd: copy.minTraderUsd,
  priceAllowance: copy.priceAllowance,
  lossLimitUsd: copy.lossLimitUsd,
})

async function fillsOf(copyIds: readonly string[]): Promise<Map<string, CopyFill[]>> {
  const byCopy = new Map<string, CopyFill[]>()
  if (copyIds.length === 0) return byCopy
  const rows = await db
    .select()
    .from(tradeCopyFills)
    .where(inArray(tradeCopyFills.copyId, [...copyIds]))
  for (const row of rows) {
    if (row.px === null || row.sz === null) continue
    const list = byCopy.get(row.copyId) ?? []
    list.push({
      fillId: `${row.walletId}:${row.fillId}`,
      marketId: parseMarketKey(row.marketKey)?.marketId ?? marketSymbol(row.marketKey),
      side: row.side,
      px: row.px,
      sz: row.sz,
      at: row.at,
      fee: row.exchangeFee + row.feeUsd,
      traderAt: row.traderAt,
      traderPx: row.traderPx,
    })
    byCopy.set(row.copyId, list)
  }
  return byCopy
}

/** What each copy banked since midnight in Toronto, after fees, in dollars. */
async function madeToday(copyIds: readonly string[]): Promise<Map<string, number>> {
  if (copyIds.length === 0) return new Map()
  const rows = await db
    .select({
      copyId: tradeCopyFills.copyId,
      made: sql<number>`sum(${tradeCopyFills.closedPnl} - ${tradeCopyFills.exchangeFee} - ${tradeCopyFills.feeUsd})`.mapWith(Number),
    })
    .from(tradeCopyFills)
    .where(
      and(
        inArray(tradeCopyFills.copyId, [...copyIds]),
        gte(tradeCopyFills.at, dayStart(dayKeyOf(Date.now())))
      )
    )
    .groupBy(tradeCopyFills.copyId)
  return new Map(rows.map((row) => [row.copyId, row.made]))
}

export type CopyList = { rows: CopyListRow[]; hearing: Hearing }

async function copyRows(userId: string, id?: string) {
  const copies = await db
    .select({
      copy: tradeCopies,
      name: tradeTraderListings.name,
      walletLabel: tradeWallets.label,
      walletKind: tradeWallets.kind,
    })
    .from(tradeCopies)
    .leftJoin(tradeTraderListings, eq(tradeTraderListings.address, tradeCopies.traderAddress))
    .leftJoin(
      tradeWallets,
      and(
        eq(tradeWallets.userId, tradeCopies.copierUserId),
        eq(tradeWallets.id, tradeCopies.copierWalletId)
      )
    )
    .where(
      and(
        eq(tradeCopies.copierUserId, userId),
        isNotNull(tradeCopies.traderAddress),
        ...(id ? [eq(tradeCopies.id, id)] : [])
      )
    )
    .orderBy(desc(tradeCopies.createdAt))
  const ids = copies.map(({ copy }) => copy.id)
  const [fills, today, skipped] = await Promise.all([
    fillsOf(ids),
    madeToday(ids),
    ids.length === 0
      ? []
      : db
          .select({ copyId: tradeCopyNotes.copyId, total: count() })
          .from(tradeCopyNotes)
          .where(inArray(tradeCopyNotes.copyId, ids))
          .groupBy(tradeCopyNotes.copyId),
  ])
  const skippedBy = new Map(skipped.map((row) => [row.copyId, row.total]))
  return copies.flatMap(({ copy, name, walletLabel, walletKind }) => {
    if (!copy.traderAddress) return []
    const { trades, ...score } = scoreCopy(fills.get(copy.id) ?? [], copy.maxOpenUsd)
    const row: CopyListRow = {
      ...score,
      id: copy.id,
      address: copy.traderAddress,
      name,
      status: copy.status,
      why:
        copy.status === "paused" && copy.pausedReason
          ? copyPauseWords(copy.pausedReason, nameOf(copy.traderAddress, name))
          : null,
      pausedItself: copy.status === "paused" && copy.pausedReason !== null && copy.pausedReason !== "you-paused",
      traderLeft: null,
      walletLabel: walletLabel ?? "Removed wallet",
      money: walletKind === "live" ? "real" : "practice",
      settings: settingsOf(copy),
      skipped: skippedBy.get(copy.id) ?? 0,
      startedAt: copy.createdAt.getTime(),
      today: ((today.get(copy.id) ?? 0) / copy.maxOpenUsd) * 100,
    }
    return [{ row, trades }]
  })
}

/** Every copy, the newest first, with whether trades are being heard. */
export async function loadCopies(userId: string): Promise<CopyList> {
  const [copies, listening] = await Promise.all([copyRows(userId), loadListening()])
  const left = await whyOutOfWinners(
    copies.flatMap(({ row }) => (row.status === "stopped" ? [] : row.address))
  )
  return {
    rows: copies.map(({ row }) =>
      row.status === "stopped" ? row : { ...row, traderLeft: left.get(row.address) ?? null }
    ),
    hearing: hearingNow(listening.listen, listening.state, Date.now()),
  }
}

export async function countCopies(userId: string): Promise<number> {
  const [row] = await db
    .select({ total: count() })
    .from(tradeCopies)
    .where(
      and(
        eq(tradeCopies.copierUserId, userId),
        isNotNull(tradeCopies.traderAddress),
        ne(tradeCopies.status, "stopped")
      )
    )
  return row.total
}

export type CopyDetail = { trades: CopiedTrade[]; skipped: SkippedTrade[] }

const SKIPPED_SHOWN = 500

/** One copy's two lists: what was copied, and what was skipped and why. */
export async function loadCopyTrades(userId: string, id: string): Promise<CopyDetail> {
  const [copy] = await copyRows(userId, id)
  if (!copy) return { trades: [], skipped: [] }
  const notes = await db
    .select()
    .from(tradeCopyNotes)
    .where(eq(tradeCopyNotes.copyId, id))
    .orderBy(desc(tradeCopyNotes.createdAt))
    .limit(SKIPPED_SHOWN)
  return {
    trades: copy.trades,
    skipped: notes.map((note) => ({
      id: note.id,
      marketId: parseMarketKey(note.marketKey)?.marketId ?? marketSymbol(note.marketKey),
      at: note.createdAt.getTime(),
      why: note.note,
    })),
  }
}

// ----- What copying a trader would have made, and did --------------------------------

export type TraderCopies = {
  /** This account's copies of the trader that are not stopped. */
  running: { id: string; money: "practice" | "real"; status: CopyListRow["status"] }[]
  /** How every copy of the trader typically did, or null before one filled. */
  speed: { laterMs: number; priceAway: number; trades: number } | null
  /** What each trade was given in the sum below. */
  dollarsPerTrade: number
  /** Null while Trade has not read the trader's trades one by one. */
  had: HadYouCopied | null
}

const HAD_DAYS = 30

export async function loadTraderCopies(
  userId: string,
  address: string,
  dollarsPerTrade: number | null
): Promise<TraderCopies> {
  const since = Date.now() - HAD_DAYS * DAY_MS
  const [copies, [record], defaults] = await Promise.all([
    db
      .select({ id: tradeCopies.id, status: tradeCopies.status, kind: tradeWallets.kind })
      .from(tradeCopies)
      .leftJoin(
        tradeWallets,
        and(
          eq(tradeWallets.userId, tradeCopies.copierUserId),
          eq(tradeWallets.id, tradeCopies.copierWalletId)
        )
      )
      .where(and(eq(tradeCopies.copierUserId, userId), eq(tradeCopies.traderAddress, address)))
      .orderBy(desc(tradeCopies.createdAt)),
    db
      .select({ keepsTrades: tradeTraderRecords.keepsTrades, readAt: tradeTraderRecords.readAt })
      .from(tradeTraderRecords)
      .where(eq(tradeTraderRecords.address, address)),
    loadCopyDefaults(),
  ])
  const fills = [...(await fillsOf(copies.map((copy) => copy.id))).values()]
  const measured = fills.flatMap((list) =>
    scoreCopy(list, COPY_DEFAULTS.maxOpenUsd).trades.flatMap(({ laterMs, priceAway }) =>
      laterMs === null || priceAway === null ? [] : { laterMs, priceAway }
    )
  )
  const laterMs = middle(measured.map((one) => one.laterMs))
  const priceAway = middle(measured.map((one) => one.priceAway))
  const speed =
    laterMs === null || priceAway === null
      ? null
      : { laterMs, priceAway, trades: measured.length }

  const dollars = Math.max(COPY_DOLLARS_MIN, dollarsPerTrade ?? defaults.dollarsPerTrade)
  let had: HadYouCopied | null = null
  if (record?.keepsTrades && record.readAt) {
    const past = await db
      .select({
        marketId: tradeTraderTrades.marketId,
        direction: tradeTraderTrades.direction,
        closedAt: tradeTraderTrades.closedAt,
        orders: tradeTraderTrades.orders,
      })
      .from(tradeTraderTrades)
      .where(
        and(
          eq(tradeTraderTrades.address, address),
          gte(tradeTraderTrades.closedAt, since),
          gte(tradeTraderTrades.openedAt, since)
        )
      )
    had = hadYouCopied(
      past.filter((trade) => trade.orders.length > 0),
      {
        ...defaultChoices(defaults),
        dollarsPerTrade: dollars,
        // One trade is never more than the most at once, or nothing is copied.
        maxOpenUsd: Math.max(defaults.maxOpenUsd, dollars),
      },
      speed?.priceAway ?? null
    )
  }
  return {
    running: copies
      .filter((copy) => copy.status !== "stopped")
      .map((copy) => ({
        id: copy.id,
        status: copy.status,
        money: copy.kind === "live" ? ("real" as const) : ("practice" as const),
      })),
    speed,
    dollarsPerTrade: dollars,
    had,
  }
}
