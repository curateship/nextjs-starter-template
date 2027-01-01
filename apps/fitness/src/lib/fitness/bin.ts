import { addDays, formatDay, todayIn } from "@/lib/fitness/dates"

/** How long a deleted program, workout, photo day or note waits in the Bin before it goes for good. */
export const BIN_DAYS = 30

/** What the Bin holds. */
export const BIN_KINDS = ["program", "workout", "photoDay", "note"] as const
export type BinKind = (typeof BIN_KINDS)[number]

/** The day something in the Bin goes for good, "Sun, Jan 31", on the reader's own clock. */
export function binGoesDay(deletedAt: string, timeZone?: string) {
  return formatDay(addDays(todayIn(timeZone, new Date(deletedAt)), BIN_DAYS))
}

export const binGoesLine = (deletedAt: string, timeZone?: string) => `Goes for good ${binGoesDay(deletedAt, timeZone)}`
