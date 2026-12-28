import type { OffDays } from "@/lib/travel/repeat-rules"

/** A repeat's switch (Travel features 9, part 119): the days it was off, by number, kept as it goes off and on. */

/** The day it has been off since, or null while it is on. */
export const offSince = (offDays: OffDays) => offDays.find((off) => off.to === null)?.from ?? null

/** Off from a day on. */
export const switchedOff = (offDays: OffDays, from: number): OffDays => (offSince(offDays) === null ? [...offDays, { from, to: null }] : offDays)

/** On again from a day on. The days it missed meanwhile stay missed, and off and on the same day leaves nothing behind. */
export const switchedOn = (offDays: OffDays, from: number): OffDays =>
  offDays.flatMap((off) => (off.to !== null ? off : from > off.from ? { ...off, to: from - 1 } : []))
