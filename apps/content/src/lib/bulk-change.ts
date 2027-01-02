/**
 * Changing several records at once from a dashboard's action bar.
 *
 * Deleting many already counted honestly: `done` went, `kept` did not. A change
 * needs a third pile. Asking forty listings to join a category when three are
 * already in it did not fail on those three and did not change them either,
 * and a result that calls them either one is a lie the admin cannot check.
 *
 * The type lives here rather than beside the tables because the dashboards
 * read it too, and a client file may not import from `@/server/*`.
 */

export type BulkChange = {
  /** The records that changed. */
  done: string[]
  /** The records already like that, so nothing was written to them. */
  same: string[]
  /** The records that could not change, each with the reason for it. */
  kept: { id: string; reason: string }[]
}

/** The reason a record that was on screen a moment ago cannot be changed. */
export const RECORD_IS_GONE = "it no longer exists"

/** One record that could not be changed, with the reason the server gave: "it no longer exists". */
export class RefusedChange extends Error {
  readonly reason: string
  constructor(reason: string) {
    super(`It could not be changed: ${reason}.`)
    this.reason = reason
  }
}

/** The most one call takes (`bulk-change-input.ts`). */
export const BULK_LIMIT = 500

/**
 * Sends a long list in parts of 500, one after the other, for a change to
 * everything a search finds. If a part fails, what went before it stays
 * changed: the rest come back as `kept`, each with the reason, so they stay
 * ticked and the person sees how far it got.
 */
export async function inParts(
  ids: readonly string[],
  send: (ids: string[]) => Promise<BulkChange>,
  describeError: (error: unknown) => string
): Promise<BulkChange> {
  if (ids.length <= BULK_LIMIT) return send([...ids])
  const result = noBulkChange()
  for (let start = 0; start < ids.length; start += BULK_LIMIT) {
    try {
      const part = await send(ids.slice(start, start + BULK_LIMIT))
      result.done.push(...part.done)
      result.same.push(...part.same)
      result.kept.push(...part.kept)
    } catch (error) {
      if (start === 0) throw error
      const reason = describeError(error).replace(/\.$/, "")
      result.kept.push(...ids.slice(start).map((id) => ({ id, reason })))
      break
    }
  }
  return result
}

/** Changes these one after the other. One that fails doesn't stop the rest, and is kept with its reason. */
export async function changeOneAtATime(
  ids: readonly string[],
  change: (id: string) => Promise<unknown>,
  describeError: (error: unknown) => string
): Promise<BulkChange> {
  const result = noBulkChange()
  for (const id of ids) {
    try {
      await change(id)
      result.done.push(id)
    } catch (error) {
      result.kept.push({ id, reason: describeError(error).replace(/\.$/, "") })
    }
  }
  return result
}

/**
 * Counts one bulk change. Anything asked for that neither changed nor was
 * already that way is gone: somebody deleted it between the list loading and
 * the button being pressed.
 */
export function countBulkChange(
  ids: string[],
  done: string[],
  same: string[]
): BulkChange {
  const accounted = new Set([...done, ...same])
  return {
    done,
    same,
    kept: ids
      .filter((id) => !accounted.has(id))
      .map((id) => ({ id, reason: RECORD_IS_GONE })),
  }
}

/**
 * Nothing was asked for, so nothing happened.
 *
 * A function rather than one shared object, because this is returned straight
 * out of a server function and a caller that pushed an id into its `done` would
 * be writing into every other caller's answer.
 */
export function noBulkChange(): BulkChange {
  return { done: [], same: [], kept: [] }
}

/** How many are named before the rest are counted. */
const NAMES_SHOWN = 5

/** "a", "a and b", "a, b, c, d, e and 12 more": names in a sentence, not a list. */
export function namesInASentence(names: string[]): string {
  if (names.length <= 1) return names[0] ?? ""
  if (names.length > NAMES_SHOWN + 1) {
    return `${names.slice(0, NAMES_SHOWN).join(", ")} and ${(names.length - NAMES_SHOWN).toLocaleString()} more`
  }
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`
}

/**
 * The refusals in words: which records did not change and why, one sentence per
 * reason. Empty when every record was accounted for, so the caller can skip the
 * failure toast entirely.
 */
export function describeBulkRefusals(
  kept: { id: string; reason: string }[],
  /** The row's name as the screen shows it. */
  titleOf: (id: string) => string,
  could = "could not be changed"
): string {
  if (kept.length === 0) return ""
  const byReason = new Map<string, string[]>()
  for (const refusal of kept) {
    byReason.set(refusal.reason, [
      ...(byReason.get(refusal.reason) ?? []),
      titleOf(refusal.id),
    ])
  }
  return [...byReason]
    .map(
      ([reason, names]) =>
        `${namesInASentence(names)} ${could}: ${reason}.`
    )
    .join(" ")
}
