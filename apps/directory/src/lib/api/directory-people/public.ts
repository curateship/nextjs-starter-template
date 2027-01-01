import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"
import type { PageWords } from "@/lib/directory/page-words"
import { pageWordsFor } from "@/server/directory/settings"

import { readPeoplePageSearch, type PeoplePageSearch } from "@/lib/directory-people/people-page"
import type { PublicPersonCard } from "@/lib/directory-people/person-card"
import { RECENT_PEOPLE_KEPT } from "@/lib/directory-people/people-browser-list"
import type { PersonEvents } from "@/lib/directory-people/person-elsewhere"
import type { PersonClaimDoor } from "@/lib/directory-people/person-owner"
import { wallClockAt } from "@/lib/events/event-time"
import type { TrackerCardList } from "@/lib/city-tracker/tracker-card"
import { findCurrentUser } from "@/server/auth/security"
import { getHumanCheckSiteKey } from "@/server/auth/turnstile"
import { trackerAccessFor } from "@/server/city-tracker/access"
import { openingNextFor } from "@/server/city-tracker/public-lists"
import { peopleCardsByIds } from "@/server/directory-people/cards"
import { personClaimDoor } from "@/server/directory-people/claims"
import { eventsOfPerson } from "@/server/directory-people/event-people"
import { personTakesMessages } from "@/server/directory-people/messages"
import { postsAboutPerson } from "@/server/directory-people/post-people"
import {
  readPeoplePage,
  readPublicPerson,
  type PeopleChoice,
  type PeopleFilterChoices,
  type PeopleGroup,
  type PeopleMap,
  type PeoplePin,
  type PublicPeoplePage,
  type PublicPerson,
  type PublicPersonPage,
  type PublicPlace,
} from "@/server/directory-people/public"
import type { StyledPeople } from "@/server/directory-people/public-lists"
import { readPeopleSettings } from "@/server/directory-people/settings"
import { siteWithPeople, takesSuggestedPeople } from "@/server/directory-people/visitor-site"
import { directorySettingsFor } from "@/server/directory/settings"
import { eventsAccessFor } from "@/server/events/public"
import { postsAccessFor, type PublicPostCard } from "@/server/posts/cards"

export type {
  PeopleChoice,
  PeopleFilterChoices,
  PeopleGroup,
  PeopleMap,
  PeoplePin,
  PublicPeoplePage,
  PublicPerson,
  PublicPersonCard,
  PublicPersonPage,
  PublicPlace,
  StyledPeople,
}

/**
 * A visitor's doors to a site's people (task people/01, Parts 8 and 24 to 36).
 * All work with no account, and each is written down in
 * `src/app/open-endpoints.ts` with its reason. A switched-off People page, or
 * a members-only one asked for by somebody signed out, answers the same as a
 * page that does not exist.
 */

/** A list of people, and whether this visitor can suggest one (Part 52). */
export type PeoplePageLoad = PublicPeoplePage & { takesSuggestions: boolean; /** The People page's own title and line. */ words: PageWords }

const readPeoplePageFn = createServerFn({ method: "GET" })
  .inputValidator(
    z.object({
      /** Whatever the address held. The handler reads it again with the route's own rule. */
      search: z.record(z.string().max(40), z.union([z.string().max(2_000), z.number()])),
      role: z.string().min(1).max(160).optional(),
    })
  )
  .handler(async ({ data }): Promise<PeoplePageLoad | null> => {
    const open = await siteWithPeople()
    if (!open) return null
    const [page, takesSuggestions, words] = await Promise.all([
      readPeoplePage(open.site, readPeoplePageSearch(data.search), open.view, data.role ?? null),
      takesSuggestedPeople(open.site.id),
      pageWordsFor(open.site, "people"),
    ])
    return page && { ...page, takesSuggestions, words }
  })

/** The People page as the address asks for it, or null if it is closed. */
export function loadPeoplePage(search: PeoplePageSearch) {
  return readPeoplePageFn({ data: { search: readPeoplePageSearch(search) } })
}

/** The page is the role, so a role left in the address says nothing. */
function withoutRole(search: PeoplePageSearch): PeoplePageSearch {
  const { role: _role, ...rest } = readPeoplePageSearch(search)
  return rest
}

/** One role's page, or null for no such role or a closed People page. */
export function loadPeopleRolePage(role: string, search: PeoplePageSearch) {
  return readPeoplePageFn({ data: { role, search: withoutRole(search) } })
}

const someoneIsSignedIn = async () => Boolean(await findCurrentUser().catch(() => null))

/** A person's page, with what the rest of the site says about them. */
export type PersonPageLoad = PublicPersonPage & {
  /** Null while the Events page is closed to this visitor. */
  events: PersonEvents | null
  /** Empty while the Posts page is. */
  posts: PublicPostCard[]
  /** "Opening next": their City tracker places still to open, or null while that page is closed to this visitor. */
  openingNext: TrackerCardList | null
  /** "Is this you?", or null while the site takes no claims and for somebody who passed away. */
  claim: PersonClaimDoor | null
  /** "Message Anna" shows (Part 54). It never says who reads it. */
  takesMessages: boolean
  humanCheckSiteKey: string | null
}

const readPersonFn = createServerFn({ method: "GET" })
  .inputValidator(z.object({ slug: z.string().min(1).max(160) }))
  .handler(async ({ data }): Promise<PersonPageLoad | null> => {
    const open = await siteWithPeople()
    const page = open && (await readPublicPerson(open.site, data.slug, open.view))
    if (!page) return null
    const { site } = open
    const [eventsOpen, postsOpen, trackerOpen] = await Promise.all([
      eventsAccessFor(site.id, someoneIsSignedIn),
      postsAccessFor(site.id, someoneIsSignedIn),
      trackerAccessFor(site.id, someoneIsSignedIn),
    ])
    const { id, left } = page.person
    const reader = await findCurrentUser().catch(() => null)
    const takesClaims = left?.reason !== "passed" && (await directorySettingsFor(site.id)).claimsEnabled
    // After the page's cache: what is upcoming changes with the clock, and the rest with who is reading.
    const [claim, takesMessages, events, posts, openingNext] = await Promise.all([
      takesClaims ? personClaimDoor(site.id, id, reader?.id ?? null) : null,
      personTakesMessages(site.id, id),
      eventsOpen ? eventsOfPerson(site.id, id, wallClockAt(page.timeZone, new Date())) : null,
      postsOpen ? postsAboutPerson(site.id, id) : [],
      // Somebody off the lists has nothing coming.
      trackerOpen && !left ? openingNextFor(site.id, id) : null,
    ])
    return { ...page, events, posts, openingNext, claim, takesMessages, humanCheckSiteKey: takesMessages ? getHumanCheckSiteKey() : null }
  })

/** One person by their address, or null: no such address, a draft and a closed People page all answer the same. */
export function loadPublicPerson(slug: string) {
  return readPersonFn({ data: { slug } })
}

const readRecentPeopleFn = createServerFn({ method: "GET" })
  .inputValidator(z.object({ ids: z.array(z.string().max(36)).max(RECENT_PEOPLE_KEPT) }))
  .handler(async ({ data }): Promise<StyledPeople | null> => {
    const open = data.ids.length ? await siteWithPeople() : null
    if (!open) return null
    const [people, { cardStyle }] = await Promise.all([
      peopleCardsByIds(open.site.id, data.ids, open.view),
      readPeopleSettings(open.site.id),
    ])
    return { people, style: cardStyle }
  })

/** Fresh cards for the people this browser opened last. Somebody unpublished or off the lists is left out. */
export function loadRecentPeople(ids: string[]) {
  return readRecentPeopleFn({ data: { ids } })
}
