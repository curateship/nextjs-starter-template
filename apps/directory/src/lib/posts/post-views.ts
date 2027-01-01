/** The records with a page of their own, whose Views card draws how often it was opened. */
export const VIEWED_RECORDS = ["listing", "event", "job", "property", "person", "place", "post"] as const
export type ViewedRecord = (typeof VIEWED_RECORDS)[number]

/** The spans a Views card can draw. */
export const POST_VIEW_SPANS = [7, 30, 365] as const
export type PostViewSpan = (typeof POST_VIEW_SPANS)[number]
export const POST_VIEW_SPAN_LABELS: Record<PostViewSpan, string> = { 7: "7 days", 30: "30 days", 365: "Year" }

export type PostViews = {
  days: PostViewSpan
  /** Only the days somebody opened it. A day with no visits has no row, and none is made up for it. */
  daily: { day: string; views: number }[]
  total: number
  previousTotal: number
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
const DAY_MS = 24 * 60 * 60 * 1000

export type ViewBar = { label: string; views: number }

/**
 * The Views tab's bars, the quiet days in between as empty ones. A year is
 * drawn by the month. Views are counted by UTC day, so the days are too.
 */
export function viewBars(views: Pick<PostViews, "days" | "daily">, at: Date): ViewBar[] {
  if (views.days === 365) {
    const year = at.getUTCFullYear()
    const month = at.getUTCMonth()
    // Thirteen, because a year back lands inside this same month of last year, and the bars add up to the total.
    return Array.from({ length: 13 }, (_, i) => {
      const start = new Date(Date.UTC(year, month - 12 + i, 1)).toISOString().slice(0, 7)
      const name = MONTHS[Number(start.slice(5)) - 1]!
      return {
        label: i === 0 ? `${name} ${start.slice(0, 4)}` : name,
        views: views.daily.reduce((sum, each) => (each.day.startsWith(start) ? sum + each.views : sum), 0),
      }
    })
  }
  const byDay = new Map(views.daily.map((each) => [each.day, each.views]))
  return Array.from({ length: views.days }, (_, i) => {
    const day = new Date(at.getTime() - (views.days - 1 - i) * DAY_MS).toISOString().slice(0, 10)
    return { label: `${MONTHS[Number(day.slice(5, 7)) - 1]} ${Number(day.slice(8))}`, views: byDay.get(day) ?? 0 }
  })
}
