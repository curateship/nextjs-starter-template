import { plural } from "@/lib/format/plural"

/** A file that wasn't added, and the sentence saying why. */
export type RefusedFile = { name: string; reason: string }

/** Names shown for one reason before "and 4 more". */
const MOST_NAMED = 5

/**
 * Every file that wasn't added, in one message: only one error shows at a
 * time, so a message each would leave only the last. Files refused for the
 * same reason share a sentence.
 */
export function refusedFilesLine(refused: readonly RefusedFile[]) {
  const byReason = new Map<string, string[]>()
  for (const { name, reason } of refused) byReason.set(reason, [...(byReason.get(reason) ?? []), `"${name}"`])
  return [...byReason]
    .map(([reason, names]) => `${named(names)} ${plural(names.length, "wasn't", "weren't")} added. ${reason}`)
    .join(" ")
}

function named(names: string[]) {
  if (names.length === 1) return names[0]
  // One name more than the limit is shown rather than counted: "and 1 more" is no shorter.
  if (names.length <= MOST_NAMED + 1) return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`
  return `${names.slice(0, MOST_NAMED).join(", ")} and ${names.length - MOST_NAMED} more`
}
