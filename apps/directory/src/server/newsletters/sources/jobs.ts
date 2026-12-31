import { and, desc, eq, ilike, inArray } from "drizzle-orm"

import { JOB_HOURS_LABELS, payText } from "@/lib/jobs/job-fields"
import { siteSearchPattern } from "@/lib/pages/site-search"
import { firstSentence } from "@/lib/posts/first-sentence"
import { readJobs } from "@/server/jobs/jobs"
import { openJobsOnSite } from "@/server/jobs/public"
import { siteJobs } from "@/server/jobs/schema"
import { aboutText, duringWindow, found, idsIn, newSince, notThese, reasons, type PlaceSource } from "@/server/newsletters/sources/shared"

export const jobsSource: PlaceSource = {
  pages: ["/jobs"],

  async find({ narrow, window, limit, leaveOut, used, only, words }, context) {
    const { site, database, at } = context
    const jobs = await readJobs(
      and(
        openJobsOnSite(site.id, at),
        duringWindow(siteJobs.openedAt, window),
        narrow.kind ? eq(siteJobs.kindId, narrow.kind) : undefined,
        only ? inArray(siteJobs.id, [...only]) : undefined,
        words ? ilike(siteJobs.title, siteSearchPattern(words)) : undefined,
        notThese(siteJobs.id, idsIn("jobs", leaveOut, used))
      ),
      database,
      { order: [desc(siteJobs.openedAt)], limit }
    )
    return jobs.map((job) =>
      found(
        {
          block: "jobs",
          id: job.id,
          name: job.title,
          path: `/jobs/${job.slug}`,
          photo: job.place.image,
          facts: [job.place.name, payText(job), job.hours ? JOB_HOURS_LABELS[job.hours] : ""],
          own: firstSentence(job.description),
          about: aboutText(job.description),
          why: newSince(window),
          stamp: payText(job),
        },
        context
      )
    )
  },

  async gone(ids, { site, database }) {
    const rows = await database
      .select({ id: siteJobs.id })
      .from(siteJobs)
      .where(and(eq(siteJobs.workspaceId, site.id), inArray(siteJobs.id, ids)))
    return reasons(ids, rows, () => "has closed")
  },

  // The Jobs page has a search box and no filters, so a kind can't go in its address.
  seeAll: async () => "/jobs",
}
