/** How many videos the New videos tab shows at first, and how many Load more adds. */
export const NEW_VIDEOS_PAGE = 60
/** The most it shows: the tab is for what is new, and each channel's own tally holds the rest. */
export const NEW_VIDEOS_MOST = 1200

/** The time the daily read starts on when it is switched on, 8:00 AM. */
export const DAILY_READ_START = 8 * 60

/** 450 as a time box holds it, "07:30". */
export function timeBoxValue(minuteOfDay: number): string {
  return `${String(Math.floor(minuteOfDay / 60)).padStart(2, "0")}:${String(minuteOfDay % 60).padStart(2, "0")}`
}

/** 450 as the rest of the app writes a time, "7:30 AM". */
export function clockWords(minuteOfDay: number): string {
  return new Date(minuteOfDay * 60_000).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "UTC" })
}

/** "07:30" as minutes past midnight, or null for a box emptied or half typed. */
export function minuteOfTimeBox(value: string): number | null {
  const match = /^(\d{2}):(\d{2})/.exec(value)
  if (!match) return null
  const minute = Number(match[1]) * 60 + Number(match[2])
  return Number(match[1]) < 24 && Number(match[2]) < 60 ? minute : null
}
