/**
 * The one switch for the YouTube and Promo reads nobody asked for:
 * Research's daily keyword checks, the X, Reddit and LinkedIn watches, and
 * YT Channel Tracker's weekly run. Off unless `VIRAL_WATCH_ENABLED=1`, so a
 * developer's machine and a review deployment never quietly spend units. A
 * project's daily Get new videos is not behind it, because somebody switched
 * that on for that project (`channel-tracker/new-videos.ts`).
 */
export function backgroundReadsEnabled(): boolean {
  return process.env.VIRAL_WATCH_ENABLED === "1"
}
