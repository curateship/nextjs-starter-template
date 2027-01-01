import { changeBin } from "@/lib/api/fitness/bin"
import type { BinKind } from "@/lib/fitness/bin"
import { describeBulkResult } from "@/lib/format/bulk-result"
import { showErrorToast } from "@/lib/toast/error-toast"

/** What each thing in the Bin is called, one and many. */
const BIN_WORDS: Record<BinKind, [one: string, many: string]> = {
  program: ["program", "programs"],
  workout: ["workout", "workouts"],
  photoDay: ["photo day", "photo days"],
  note: ["note", "notes"],
}

const DONE = { bin: "deleted", putBack: "put back", forGood: "deleted for good" } as const

/** Says which of several didn't go through. One on its own says it in the same words. */
export function sayKept({ done, kept }: { done: string[]; kept: string[] }, one: string, many: string, verb: string) {
  if (kept.length) showErrorToast(describeBulkResult({ done: done.length, kept: kept.length, one, many, verb }))
}

/**
 * Moves things to the Bin, puts them back or deletes them for good, and says
 * which were refused. Delete never asks first, since the Bin keeps them for 30
 * days (Tyler, 1 Jan 2027, pick 22). Only deleting for good asks.
 */
export async function runBin(action: keyof typeof DONE, kind: BinKind, ids: string[]) {
  const result = await changeBin(action, kind, ids)
  sayKept(result, ...BIN_WORDS[kind], DONE[action])
  return result
}
