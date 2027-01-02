/** What a featured spot did for its page, in a sentence or two (task directory/52, Part 27). */
export function spotViewsText(views: { during: number; days: number; before: number; daysBefore: number }, running: boolean): string {
  const during = views.during / views.days
  const before = views.before / views.daysBefore
  const counted = `${views.during.toLocaleString()} ${views.during === 1 ? "view" : "views"} in ${views.days} ${views.days === 1 ? "day" : "days"}${running ? " so far" : ""}, ${aDay(during)}.`
  const compared = `The ${views.daysBefore} days before had ${aDay(before)}.`
  if (during > before) return `${counted} ${compared}`
  // Said plainly, so nobody buys another one thinking it worked.
  return `${counted} ${compared} ${running ? "It has brought no more views yet." : "It brought no more views."}`
}

/** A whole number where there is one, and one decimal under ten, where a whole number would hide the change. */
function aDay(count: number): string {
  if (count === 0) return "none a day"
  if (count < 0.1) return "less than 1 a day"
  const shown = count < 10 ? Number(count.toFixed(1)) : Math.round(count)
  return `about ${shown.toLocaleString()} a day`
}
