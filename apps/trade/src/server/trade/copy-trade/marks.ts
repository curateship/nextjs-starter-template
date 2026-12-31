import { randomUUID } from "node:crypto"
import { and, count, eq, inArray } from "drizzle-orm"

import { TRADER_ERRORS, type TraderFolder } from "@/lib/copy-trade/trader"
import { readWalletAddress, walletAddressProblem } from "@/lib/free-tools/wallet-checker"
import { db, type CustomShellDb } from "@/server/db"
import { loadTraderFolders } from "@/server/trade/copy-trade/list"
import { tradeTraderFolders, tradeTraderHidden, tradeTraderMarks } from "@/server/trade/schema"

/**
 * What an admin marks on a trader: followed, filed in a folder, noted, added
 * by hand. All of it is that admin's own. Hiding is the one shared thing: a
 * hidden wallet leaves the table for every admin.
 */

export const FOLDER_NAME_MAX = 80
const MOST_FOLDERS = 50

type MarkValues = Partial<
  Pick<typeof tradeTraderMarks.$inferInsert, "followingSince" | "folderId" | "notes" | "addedAt" | "openedAt">
>

/** An address in the one shape Trade stores, or a sentence saying what is wrong with it. */
export function traderAddress(typed: string): string {
  const address = readWalletAddress(typed)
  if (!address) throw new Error(walletAddressProblem(typed) ?? "That is not a wallet address.")
  return address
}

export async function markTraders(
  userId: string,
  addresses: readonly string[],
  values: MarkValues,
  database: CustomShellDb = db
): Promise<void> {
  if (addresses.length === 0) return
  await database
    .insert(tradeTraderMarks)
    .values([...new Set(addresses)].map((address) => ({ userId, address, ...values })))
    .onConflictDoUpdate({ target: [tradeTraderMarks.userId, tradeTraderMarks.address], set: values })
}

export async function followTraders(
  userId: string,
  addresses: readonly string[],
  follow: boolean,
  database: CustomShellDb = db
): Promise<void> {
  await markTraders(userId, addresses, { followingSince: follow ? new Date() : null }, database)
}

/** Puts traders in one of the admin's own folders, or in none. */
export async function fileTraders(
  userId: string,
  addresses: readonly string[],
  folderId: string | null,
  database: CustomShellDb = db
): Promise<void> {
  if (folderId) await ownFolder(userId, folderId, database)
  await markTraders(userId, addresses, { folderId }, database)
}

async function ownFolder(userId: string, folderId: string, database: CustomShellDb) {
  const [folder] = await database
    .select({ id: tradeTraderFolders.id })
    .from(tradeTraderFolders)
    .where(and(eq(tradeTraderFolders.id, folderId), eq(tradeTraderFolders.userId, userId)))
  if (!folder) throw new Error(TRADER_ERRORS.noFolder)
}

function folderName(typed: string): string {
  const name = typed.trim().replace(/\s+/g, " ").slice(0, FOLDER_NAME_MAX)
  if (!name) throw new Error(TRADER_ERRORS.folderNeedsName)
  return name
}

/** Makes a folder and puts the traders given in it. */
export async function createTraderFolder(
  userId: string,
  typed: string,
  addresses: readonly string[],
  database: CustomShellDb = db
): Promise<{ id: string; folders: TraderFolder[] }> {
  const name = folderName(typed)
  const [{ total }] = await database
    .select({ total: count() })
    .from(tradeTraderFolders)
    .where(eq(tradeTraderFolders.userId, userId))
  if (total >= MOST_FOLDERS) throw new Error(TRADER_ERRORS.tooManyFolders)
  const [made] = await database
    .insert(tradeTraderFolders)
    .values({ id: randomUUID(), userId, name })
    .onConflictDoNothing()
    .returning({ id: tradeTraderFolders.id })
  if (!made) throw new Error(TRADER_ERRORS.folderNameTaken)
  await markTraders(userId, addresses, { folderId: made.id }, database)
  return { id: made.id, folders: await loadTraderFolders(userId, database) }
}

/** Its traders stay in the table, in no folder. */
export async function deleteTraderFolder(
  userId: string,
  folderId: string,
  database: CustomShellDb = db
): Promise<void> {
  const gone = await database
    .delete(tradeTraderFolders)
    .where(and(eq(tradeTraderFolders.id, folderId), eq(tradeTraderFolders.userId, userId)))
    .returning({ id: tradeTraderFolders.id })
  if (gone.length === 0) throw new Error(TRADER_ERRORS.noFolder)
}

export async function hideTraders(
  userId: string,
  addresses: readonly string[],
  hide: boolean,
  database: CustomShellDb = db
): Promise<void> {
  if (addresses.length === 0) return
  if (hide) {
    await database
      .insert(tradeTraderHidden)
      .values(addresses.map((address) => ({ address, hiddenBy: userId })))
      .onConflictDoNothing()
  } else {
    await database.delete(tradeTraderHidden).where(inArray(tradeTraderHidden.address, [...addresses]))
  }
}
