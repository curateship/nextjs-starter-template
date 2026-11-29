/**
 * The one switch for every YouTube or Promo read the app starts on its own:
 * Research's daily keyword checks, the X, Reddit and LinkedIn watches, and
 * YT Channel Tracker's weekly run. Off unless `VIRAL_WATCH_ENABLED=1`, so a
 * developer's machine and a review deployment never quietly spend units.
 */
export function backgroundReadsEnabled(): boolean {
  return process.env.VIRAL_WATCH_ENABLED === "1"
}
