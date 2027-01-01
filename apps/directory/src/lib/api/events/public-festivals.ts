import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"
import type { PageWords } from "@/lib/directory/page-words"
import { pageWordsFor } from "@/server/directory/settings"

import { listedEventsAt, timeZoneLabel, wallClockAt } from "@/lib/events/event-time"
import type { PublicFestivalCard } from "@/lib/events/festivals"
import type { PersonCardStyle } from "@/lib/directory-people/person-fields"
import type { PublicPersonCard } from "@/lib/directory-people/person-card"
import { findCurrentUser } from "@/server/auth/security"
import { trackerAccessFor } from "@/server/city-tracker/access"
import { withJustOpened } from "@/server/city-tracker/public-lists"
import { readPageVisibility } from "@/server/content/pages"
import {
  publicListingCardsByIds,
  visitorSite,
  type PublicListingCard,
  type PublicSite,
} from "@/server/directory/public"
import { siteTimeZone } from "@/server/directory/settings"
import { peopleCardsOnEvents } from "@/server/directory-people/event-people"
import { readPeopleSettings } from "@/server/directory-people/settings"
import { festivalsAccessFor } from "@/server/events/open-festivals"
import type { FestivalScheduleEvent, ListedEvent } from "@/server/events/public"
import {
  readPublicFestival,
  readPublicFestivals,
  readUpcomingFestivals,
  type PublicFestival,
} from "@/server/events/public-festivals"
import { dealsClockFor, withDealTags } from "@/server/promotions/deal-tags"

/**
 * The public festival pages' two doors (task events/38). Neither carries a
 * guard, because a public page that needs a session is not a public page; both
 * are written down in `src/app/open-endpoints.ts` with the reason.
 *
 * Each checks the Festivals page's switch and the Events page's before reading
 * anything, because anyone can call these directly. "Now" is the site's own
 * clock, worked out on every request, after the cache.
 */

const someoneIsSignedIn = async () => Boolean(await findCurrentUser().catch(() => null))

async function siteWithOpenFestivals() {
  const site = await visitorSite()
  if (!site) return null
  const access = await festivalsAccessFor(site.id, someoneIsSignedIn)
  return access ? { site, access } : null
}

const readFestivalsFn = createServerFn({ method: "GET" }).handler(
  async (): Promise<{ site: PublicSite; festivals: PublicFestivalCard[]; words: PageWords } | null> => {
    const open = await siteWithOpenFestivals()
    if (!open) return null
    const now = wallClockAt(await siteTimeZone(open.site.id), new Date())
    const [list, words] = await Promise.all([readPublicFestivals(open.site, now), pageWordsFor(open.site, "festivals")])
    return { ...list, words }
  }
)

/** Every published festival on the visited site, for the Festivals page. */
export function loadPublicFestivals() {
  return readFestivalsFn()
}

/** One event on the schedule, as this moment finds it. */
export type FestivalEventRow = ListedEvent & Pick<FestivalScheduleEvent, "categories" | "placeSlug">

export type PublicFestivalView = {
  site: PublicSite
  festival: PublicFestival
  /** The whole schedule, soonest first, over or not. */
  events: FestivalEventRow[]
  /** "Eastern Time": the zone every time on the page is in. */
  zone: string
  /** "2026-07-04", the site's today. */
  today: string
  /** Its last event is over. */
  ended: boolean
  /** Another festival is on or coming up, so an ended one can point to them. */
  moreComingUp: boolean
  /** "Places taking part", A to Z. Empty while the Directory page is closed to this visitor. */
  places: PublicListingCard[]
  /** "Who's appearing": everybody on its events, each once, by their first (task people/01, Part 44). */
  people: PublicPersonCard[]
  peopleStyle: PersonCardStyle
  /**
   * The calendar file, and whether a calendar app can subscribe to it. It can
   * only while the page is open to everyone, because an app never signs in.
   */
  calendar: { url: string; canSubscribe: boolean }
  shareImageVersion: string
}

const readFestivalFn = createServerFn({ method: "GET" })
  .inputValidator(z.object({ slug: z.string().min(1).max(160) }))
  .handler(async ({ data }): Promise<PublicFestivalView | null> => {
    const open = await siteWithOpenFestivals()
    if (!open) return null
    const { site } = open
    const at = new Date()
    const now = wallClockAt(await siteTimeZone(site.id), at)
    const today = now.slice(0, 10)
    const page = await readPublicFestival(site, data.slug, today)
    if (!page) return null

    const { events, timeZone, ...rest } = page
    const rows = listedEventsAt(events, timeZone, at).map(
      ({ listingId: _listingId, ...event }) => event
    )
    const ended = rows.length > 0 && rows.every((event) => event.ended)
    return {
      ...rest,
      events: rows,
      zone: timeZoneLabel(timeZone),
      today,
      ended,
      moreComingUp: ended && (await readUpcomingFestivals(site, now, 1)).length > 0,
      places: await placesTakingPart(site.id, events),
      people: await peopleCardsOnEvents(site.id, events.map((event) => event.id), someoneIsSignedIn),
      peopleStyle: (await readPeopleSettings(site.id)).cardStyle,
      calendar: {
        url: `${site.url}/festivals/${page.festival.slug}/calendar.ics`,
        canSubscribe: open.access === "everyone",
      },
    }
  })

/**
 * One card for each published listing that holds an event, with its Deal and
 * Just opened tags.
 * Read after the page's cache, because who may open the Directory and Deals
 * pages differs from one visitor to the next.
 */
async function placesTakingPart(
  siteId: string,
  events: { listingId: string | null }[]
): Promise<PublicListingCard[]> {
  const ids = events.flatMap((event) => event.listingId ?? [])
  if (ids.length === 0) return []
  const visibility = await readPageVisibility(siteId, "/directory")
  if (visibility === "off") return []
  if (visibility === "members" && !(await someoneIsSignedIn())) return []
  const cards = await publicListingCardsByIds(siteId, ids)
  if (cards.length === 0) return []
  cards.sort((a, b) => a.title.localeCompare(b.title, "en"))
  const [deals, tracker] = await Promise.all([dealsClockFor(siteId, someoneIsSignedIn), trackerAccessFor(siteId, someoneIsSignedIn)])
  return withJustOpened(siteId, await withDealTags(siteId, cards, deals), Boolean(tracker))
}

/** One published festival by its address, or null if there is not one. */
export function loadPublicFestival(slug: string) {
  return readFestivalFn({ data: { slug } })
}
