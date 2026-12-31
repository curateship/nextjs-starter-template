import { eq } from "drizzle-orm"

import type { BroadcastBlock } from "@/lib/broadcasts/blocks"
import { asContent, NEWSLETTER_AREA, readBlockContent, type BlockContents, type NewsletterBlock } from "@/lib/newsletters/block-types"
import { uuid } from "@/server/auth/security"
import { addPlace, AT, closeTrackerWorld, daysLater, publishedListing, trackerWorld } from "@/server/city-tracker/test-tracker"
import { setPageVisibility } from "@/server/content/pages"
import { categories, directoryAwardPlaces, directoryAwardQuestions, directoryAwards, directoryListings } from "@/server/directory/schema"
import { eventFestivals, siteEvents } from "@/server/events/schema"
import { siteJobs } from "@/server/jobs/schema"
import { newsletterDrafts } from "@/server/newsletters/schema"
import { sitePosts } from "@/server/posts/schema"
import { sitePromotions } from "@/server/promotions/schema"
import { customShellBroadcasts } from "@/server/schema"

/**
 * A site with something of every type for the Newsletters tests, built on the
 * City tracker's two sites. The clock says Wednesday, December 30, 2026, noon
 * in Toronto, and anything called `soon` went up the day before.
 */

export { AT, daysLater }
export const closeNewsletterWorld = closeTrackerWorld
export type NewsletterWorld = Awaited<ReturnType<typeof newsletterWorld>>

const slugOf = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-")
const DOC = (words: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: words }] }] })

export async function newsletterWorld() {
  const world = await trackerWorld()
  const { database, alpha } = world
  // The bistro is an old place, so nothing is new until a test says so.
  await database.update(directoryListings).set({ firstPublishedAt: daysLater(-90), createdAt: daysLater(-90) }).where(eq(directoryListings.id, world.bistro.id))
  // These three pages start off on a new site.
  for (const path of ["/city-tracker", "/real-estate", "/people"]) await setPageVisibility(alpha, { path, visibility: "everyone" }, database)
  const made = { createdAt: daysLater(-60), updatedAt: daysLater(-60) }

  return {
    ...world,

    async listing(title: string, over: Partial<typeof directoryListings.$inferInsert> = {}, site = alpha) {
      const { id } = await publishedListing(database, site, title)
      await database.update(directoryListings).set({ firstPublishedAt: daysLater(-1), metaDescription: `${title} in short.`, ...over }).where(eq(directoryListings.id, id))
      return id
    },

    async event(title: string, startDate: string, over: Partial<typeof siteEvents.$inferInsert> = {}) {
      const id = uuid()
      await database.insert(siteEvents).values({
        id, workspaceId: alpha, title, slug: slugOf(title), body: DOC(`All about ${title}.`), summary: `${title} in short.`,
        status: "published", publishedAt: daysLater(-1), startDate, startTime: "19:00", placeName: "The Rex", ...made, ...over,
      })
      return id
    },

    async deal(title: string, over: Partial<typeof sitePromotions.$inferInsert> = {}) {
      const id = uuid()
      await database.insert(sitePromotions).values({
        id, workspaceId: alpha, listingId: world.bistro.id, title, slug: slugOf(title), description: `${title} in short. More of it.`,
        dealType: "other", headline: "Free dessert", startDate: "2026-12-01", status: "published", publishedAt: daysLater(-1), ...made, ...over,
      })
      return id
    },

    async post(title: string, over: Partial<typeof sitePosts.$inferInsert> = {}) {
      const id = uuid()
      await database.insert(sitePosts).values({
        id, workspaceId: alpha, title, slug: slugOf(title), body: DOC(`All about ${title}.`), summary: `${title} in short.`,
        status: "published", publishedAt: daysLater(-1), ...made, ...over,
      })
      return id
    },

    async job(title: string, over: Partial<typeof siteJobs.$inferInsert> = {}) {
      const id = uuid()
      await database.insert(siteJobs).values({
        id, workspaceId: alpha, title, slug: slugOf(title), description: `${title} in short.`, listingId: world.bistro.id,
        payFromCents: 2_000, payPer: "hour", status: "open", openedAt: daysLater(-1), closesAt: daysLater(20), ...made, ...over,
      })
      return id
    },

    /** A published vote. The listings named are its winners, each of a question of its own. */
    async award(title: string, over: Partial<typeof directoryAwards.$inferInsert> = {}, winners: string[] = []) {
      const id = uuid()
      await database.insert(directoryAwards).values({
        id, workspaceId: alpha, title, slug: slugOf(title), status: "published", publishedAt: daysLater(-30),
        opensDate: "2026-12-01", opensTime: "09:00", closesDate: "2027-01-20", closesTime: "17:00", ...made, ...over,
      })
      for (const [position, listingId] of winners.entries()) {
        const [questionId, categoryId] = [uuid(), uuid()]
        // A question with no category is on no page.
        await database.insert(categories).values({ id: categoryId, workspaceId: alpha, name: `Kind ${position}`, slug: `kind-${categoryId}`, ...made })
        await database.insert(directoryAwardQuestions).values({ id: questionId, awardId: id, workspaceId: alpha, title: `Question ${position + 1}`, categoryId, position, createdAt: made.createdAt })
        await database.insert(directoryAwardPlaces).values({ id: uuid(), workspaceId: alpha, awardId: id, questionId, listingId, place: "winner", votes: 5, createdAt: made.createdAt })
      }
      return id
    },

    /** A festival with one event, on January 9. */
    async festival(title: string) {
      const id = uuid()
      await database.insert(eventFestivals).values({ id, workspaceId: alpha, title, slug: slugOf(title), status: "published", publishedAt: daysLater(-1), ...made })
      await this.event(`${title} opening`, "2027-01-09", { festivalId: id })
      return id
    },

    place: (name: string, options: Parameters<typeof addPlace>[2] = {}) => addPlace(world, name, options),

    /** A newsletter that has gone out, or a draft waiting. */
    async issue(blocks: BroadcastBlock[], writtenAt: Date, over: Partial<typeof customShellBroadcasts.$inferInsert> = {}, draft: Partial<typeof newsletterDrafts.$inferInsert> = {}) {
      const id = uuid()
      await database.insert(customShellBroadcasts).values({
        id, workspaceId: alpha, appArea: NEWSLETTER_AREA, subject: "An issue", blocks, status: "sent", sentAt: writtenAt, createdAt: writtenAt, updatedAt: writtenAt, ...over,
      })
      await database.insert(newsletterDrafts).values({ broadcastId: id, workspaceId: alpha, coversFrom: daysLater(-7, writtenAt), coversTo: writtenAt, writtenAt, ...draft })
      return id
    },
  }
}

/** One of Newsletters' blocks as an email stores it. */
export function newsletterBlock<Kind extends NewsletterBlock>(kind: Kind, content: Partial<BlockContents[Kind]> = {}): BroadcastBlock {
  return { id: uuid(), kind: "app", appKind: kind, content: asContent(readBlockContent(kind, content)) }
}
