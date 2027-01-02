import { plural } from "@/lib/format/plural"

/**
 * An owner's line under a deal on the business dashboard: "300 views all time · 45
 * tapped Show code". A deal with no Show code button says its views alone. It
 * says all time because an event's line beside it counts 30 days as well. Each number is
 * people, counted once a day each, so one person reloading the page all
 * afternoon is one view.
 */
export function dealCountsText(counts: {
  views: number
  codeTaps: number | null
}): string {
  const views = `${counts.views.toLocaleString("en-US")} ${plural(counts.views, "view")} all time`
  if (counts.codeTaps === null) return views
  return `${views} · ${counts.codeTaps.toLocaleString("en-US")} tapped Show code`
}
