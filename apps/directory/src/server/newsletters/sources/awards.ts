import { and, desc, eq, ilike, inArray } from "drizzle-orm"

import { awardStage } from "@/lib/directory/awards"
import { formatEventMonthDay } from "@/lib/events/event-time"
import { siteSearchPattern } from "@/lib/pages/site-search"
import { siteDay } from "@/lib/posts/site-day"
import { awardClosesText, readPublicAward } from "@/server/directory/awards"
import { directoryAwards, directoryListings } from "@/server/directory/schema"
import { aboutText, duringWindow, found, idsIn, keyOf, notThese, reasons, type PlaceSource } from "@/server/newsletters/sources/shared"

/**
 * The readers' choice awards (Part 20): the ones with voting open, and the
 * winners of the ones whose results are out.
 */

/** Open awards. The Never repeat number does not count here: voting is worth saying for as long as it is open. */
export const votingSource: PlaceSource = {
  pages: ["/awards"],

  async find({ limit, leaveOut, only, words }, context) {
    const { site, database, at, timeZone } = context
    const rows = await database
      .select()
      .from(directoryAwards)
      .where(
        and(
          eq(directoryAwards.workspaceId, site.id),
          eq(directoryAwards.status, "published"),
          only ? inArray(directoryAwards.id, [...only]) : undefined,
          words ? ilike(directoryAwards.title, siteSearchPattern(words)) : undefined,
          notThese(directoryAwards.id, idsIn("voting", leaveOut))
        )
      )
      .orderBy(directoryAwards.closesDate, directoryAwards.closesTime, directoryAwards.id)
    return rows
      .filter((row) => awardStage(row, timeZone, at) === "open")
      .slice(0, limit)
      .map((row) =>
        found(
          {
            block: "voting",
            id: row.id,
            name: row.title,
            path: `/awards/${row.slug}`,
            photo: "",
            facts: [`Voting closes ${awardClosesText(row)}`],
            own: row.intro,
            about: aboutText(row.intro),
            why: "Voting is open",
            stamp: `${row.closesDate}|${row.closesTime}`,
          },
          context
        )
      )
  },

  async gone(ids, { site, database, at, timeZone }) {
    const rows = await database.select().from(directoryAwards).where(and(eq(directoryAwards.workspaceId, site.id), inArray(directoryAwards.id, ids)))
    return reasons(ids, rows, (row) => (row.status !== "published" ? "was taken down" : awardStage(row, timeZone, at) === "closed" ? "has closed its voting" : "is not open for voting yet"))
  },

  seeAll: async () => "/awards",
}

/** A winner's id: the question it won and its listing. */
const winnerId = (questionId: string, listingId: string) => `${questionId}:${listingId}`

export const winnersSource: PlaceSource = {
  pages: ["/awards", "/directory"],

  async find({ window, limit, leaveOut, used, only, words }, context) {
    const { site, database, at, timeZone } = context
    const awards = await database
      .select({ slug: directoryAwards.slug, resultsAt: directoryAwards.resultsAt })
      .from(directoryAwards)
      .where(
        and(
          eq(directoryAwards.workspaceId, site.id),
          eq(directoryAwards.status, "published"),
          window ? duringWindow(directoryAwards.resultsAt, window) : undefined
        )
      )
      .orderBy(desc(directoryAwards.resultsAt), directoryAwards.id)
    const out = new Set([...idsIn("winners", leaveOut, used), ...idsIn("listings", leaveOut)])
    const winners = []
    for (const { slug, resultsAt } of awards) {
      if (!resultsAt) continue
      if (winners.length >= limit) break
      const page = await readPublicAward(site, slug, {}, database, at)
      for (const question of page?.results ?? []) {
        for (const { place, listing } of question.places) {
          const id = winnerId(question.questionId, listing.id)
          if (place !== "winner" || out.has(id) || out.has(listing.id) || (only && !only.includes(id))) continue
          if (words && !listing.title.toLowerCase().includes(words.toLowerCase())) continue
          winners.push(
            found(
              {
                block: "winners",
                id,
                name: listing.title,
                // The results, not the listing: that is where it says what it won.
                path: `/awards/${slug}`,
                photo: listing.featuredImage,
                facts: [question.title, page!.award.title],
                own: listing.metaDescription,
                about: aboutText(`Won ${question.title} in ${page!.award.title}.`, listing.metaDescription),
                why: `Results out ${formatEventMonthDay(siteDay(timeZone, resultsAt))}`,
                same: [keyOf("listings", listing.id)],
                stamp: question.title,
              },
              context
            )
          )
        }
      }
    }
    return winners.slice(0, limit)
  },

  async gone(ids, { site, database }) {
    const listingOf = (id: string) => id.slice(id.indexOf(":") + 1)
    const rows = await database
      .select({ id: directoryListings.id, status: directoryListings.status })
      .from(directoryListings)
      .where(and(eq(directoryListings.workspaceId, site.id), inArray(directoryListings.id, ids.map(listingOf))))
    const byListing = reasons(ids.map(listingOf), rows, (row) => (row.status === "closed" ? "has closed" : "was taken down"))
    return new Map(ids.map((id) => [id, byListing.get(listingOf(id)) ?? "was taken down"]))
  },

  seeAll: async () => "/awards",
}
