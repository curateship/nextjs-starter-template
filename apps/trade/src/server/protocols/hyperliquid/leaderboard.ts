import { z } from "zod"

import { num } from "@/lib/protocols/hyperliquid/translate"

/**
 * The file behind Hyperliquid's own leaderboard page: every wallet on it, 49
 * thousand of them in 40 MB, with what each made and traded over a day, a
 * week, a month and all time.
 *
 * **It is not in Hyperliquid's API docs**, so it can change shape or go away
 * without a word. Everything in it is read as untrusted: a row that does not
 * fit is counted and skipped, and the caller decides whether what is left is
 * still the leaderboard.
 *
 * **It adds linked wallets together.** Checked on 31 Dec 2026: the row for
 * 0x7839…9916 said $14.9 million and $30 billion traded in a month, the
 * wallet itself held $0.86 million and traded $1.3 million, and the rest sat
 * in the 80 wallets linked to it.
 *
 * It is read as it arrives, one row at a time. Parsing 40 MB in one go would
 * stop everything else in the process for the best part of a second and hold
 * several hundred MB while it did.
 */
const LEADERBOARD_URL =
  "https://stats-data.hyperliquid.xyz/Mainnet/leaderboard"

/**
 * What every row begins with, however the file is laid out: on 31 Dec 2026 it
 * came with line breaks and spaces. A quote inside a name is escaped, so no
 * name can fake it.
 */
const ROW_START = /\{\s*"ethAddress"\s*:/g

/** Kept from text with no row in it yet, so a start cut in two is still seen. */
const ROW_START_ROOM = 200

function rowStart(text: string, from = 0): number {
  ROW_START.lastIndex = from
  return ROW_START.exec(text)?.index ?? -1
}

/** Rows handed over at a time. */
const BATCH = 500

/** A single row is a few hundred characters. More than this is not one. */
const LONGEST_ROW = 20_000

export type ListedWallet = {
  address: string
  /** Typed by the wallet's owner. Cleaned, and never trusted as markup. */
  name: string | null
  accountValue: number
  dayPnl: number
  /** Percent, Hyperliquid's own figure. */
  dayPercent: number
  monthPnl: number
  monthPercent: number
  monthVolume: number
  allPnl: number
  allPercent: number
  allVolume: number
}

export type LeaderboardRead = {
  read: number
  /** Rows that did not fit the shape. */
  skipped: number
  /** The end of the list arrived, so a wallet not in it is not listed. */
  complete: boolean
}

const figure = z.string().transform((text, ctx) => {
  const value = num(text)
  if (value === null) {
    ctx.addIssue({ code: "custom", message: "not a number" })
    return z.NEVER
  }
  return value
})

const windowSchema = z.object({ pnl: figure, roi: figure, vlm: figure })

const rowSchema = z.object({
  ethAddress: z.string().regex(/^0x[0-9a-fA-F]{40}$/),
  accountValue: figure,
  windowPerformances: z
    .array(z.tuple([z.string(), windowSchema]))
    .transform((windows) => new Map(windows)),
  displayName: z.string().nullish(),
})

const LONGEST_NAME = 40

/** Control and direction-changing characters out, one line, kept short. */
export function cleanTraderName(typed: string | null | undefined): string | null {
  const cleaned = (typed ?? "")
    .replace(/\p{C}/gu, "")
    .replace(/\s+/gu, " ")
    .trim()
  return cleaned ? [...cleaned].slice(0, LONGEST_NAME).join("") : null
}

/** One row of the file, or null when it is not one Trade can read. */
function readLeaderboardRow(text: string): ListedWallet | null {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return null
  }
  const parsed = rowSchema.safeParse(raw)
  if (!parsed.success) return null
  const { ethAddress, accountValue, windowPerformances, displayName } =
    parsed.data
  const day = windowPerformances.get("day")
  const month = windowPerformances.get("month")
  const all = windowPerformances.get("allTime")
  if (!day || !month || !all) return null
  return {
    address: ethAddress.toLowerCase(),
    name: cleanTraderName(displayName),
    accountValue,
    dayPnl: day.pnl,
    dayPercent: day.roi * 100,
    monthPnl: month.pnl,
    monthPercent: month.roi * 100,
    monthVolume: month.vlm,
    allPnl: all.pnl,
    allPercent: all.roi * 100,
    allVolume: all.vlm,
  }
}

/** Cuts a row out of the text between two row starts. */
function rowText(between: string): string {
  return between.slice(0, between.lastIndexOf("}") + 1)
}

/**
 * Reads the text of the file into batches of wallets. Apart from the download
 * so a test can hand it any text in any size of piece.
 */
export async function readLeaderboardText(
  pieces: AsyncIterable<string>,
  onWallets: (wallets: ListedWallet[]) => Promise<void>
): Promise<LeaderboardRead> {
  let waiting = ""
  let batch: ListedWallet[] = []
  let read = 0
  let skipped = 0

  const take = async (text: string) => {
    const wallet = readLeaderboardRow(text)
    if (!wallet) {
      skipped += 1
      return
    }
    read += 1
    batch.push(wallet)
    if (batch.length < BATCH) return
    const full = batch
    batch = []
    await onWallets(full)
  }

  for await (const piece of pieces) {
    waiting += piece
    let start = rowStart(waiting)
    if (start < 0) {
      // Nothing that looks like a row yet. Keep just enough to recognise one
      // that was cut in two by the edge of a piece.
      waiting = waiting.slice(-ROW_START_ROOM)
      continue
    }
    let next = rowStart(waiting, start + 1)
    while (next >= 0) {
      // The comma between two rows sits after the first one's last brace.
      await take(rowText(waiting.slice(start, next)))
      start = next
      next = rowStart(waiting, start + 1)
    }
    waiting = waiting.slice(start)
    if (waiting.length > LONGEST_ROW) {
      skipped += 1
      waiting = ""
    }
  }

  // The last row is followed by the end of the file, `]}`. Without it the
  // download was cut short, and the row in hand may be half of one.
  const last = /^(.*\})\s*\]\s*\}\s*$/s.exec(waiting)?.[1]
  if (last) await take(last)
  if (batch.length > 0) await onWallets(batch)
  return { read, skipped, complete: last !== undefined }
}

async function* textOf(body: ReadableStream<Uint8Array>): AsyncIterable<string> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      yield decoder.decode(value, { stream: true })
    }
    yield decoder.decode()
  } finally {
    await reader.cancel().catch(() => {})
  }
}

/** Downloads the file and hands over its wallets in batches. */
export async function readHyperliquidLeaderboard(
  onWallets: (wallets: ListedWallet[]) => Promise<void>
): Promise<LeaderboardRead> {
  const response = await fetch(LEADERBOARD_URL, {
    signal: AbortSignal.timeout(180_000),
    redirect: "error",
  })
  if (!response.ok || !response.body) {
    throw new Error(`Hyperliquid's leaderboard file answered ${response.status}.`)
  }
  return await readLeaderboardText(textOf(response.body), onWallets)
}
