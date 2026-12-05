import { eq } from "drizzle-orm"

import { videoOutlierTimes, type TallyVideo } from "@/lib/content-app/channel-tracker/tally"
import { isOutlier, timesText } from "@/lib/content-app/outliers"
import { NOTICE_HEADINGS } from "@/lib/social/notice-words"
import type { CustomShellDb } from "@/server/db"
import { contentChannelTallies } from "@/server/content-app/schema"
import { noticeRung, ringBell } from "@/server/social/notices"

/** What the bell needs of a video, before and after a run. */
export type BellVideo = Pick<TallyVideo, "id" | "kind" | "views" | "title" | "postedAt">

/**
 * The bell on a new outlier (Features task Part 1; Tyler, 4 Dec 2026: "Once
 * per new outlier"): after a run of a saved tally, each video that is an
 * outlier now and was not before the run rings the bell once, naming the
 * video and how far past the usual it is. A video already rung is never
 * rung again, even when it drops back and rises once more, because the
 * notice's own id is kept. A tally's first run rings nothing: every video
 * is new then.
 */
export async function ringNewVideoOutliers(tallyId: string, before: readonly BellVideo[], after: readonly BellVideo[], at: Date, database: CustomShellDb): Promise<number> {
  if (!before.length) return 0
  const [tally] = await database
    .select({ ownerId: contentChannelTallies.ownerId, title: contentChannelTallies.title, savedAt: contentChannelTallies.savedAt, isSample: contentChannelTallies.isSample })
    .from(contentChannelTallies)
    .where(eq(contentChannelTallies.id, tallyId))
    .limit(1)
  if (!tally || !tally.savedAt || tally.isSample) return 0
  const was = videoOutlierTimes(before)
  const times = videoOutlierTimes(after)
  const fresh = after.filter((video) => isOutlier(times.get(video.id)) && !isOutlier(was.get(video.id)))
  let rung = 0
  for (const video of fresh) {
    const targetId = `${tallyId}:${video.id}`
    if (await noticeRung("yt_outlier", targetId, database)) continue
    const params = new URLSearchParams({ tool: "yt-channel", tally: tallyId, open: video.id })
    if (video.kind !== "long") params.set("kind", video.kind)
    await ringBell(
      tally.ownerId,
      {
        kind: "yt_outlier",
        targetId,
        message: `${NOTICE_HEADINGS.yt_outlier}${tally.title}`,
        detail: `"${video.title}" is at ${timesText(times.get(video.id) ?? 0)} for ${tally.title}. Open it in YT Channel Tracker.`,
        href: `/admin/projects?${params.toString()}`,
      },
      database,
      at
    )
    rung += 1
  }
  return rung
}
