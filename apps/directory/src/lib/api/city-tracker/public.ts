import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"
import type { PageWords } from "@/lib/directory/page-words"
import { pageWordsFor } from "@/server/directory/settings"

import { readTrackerPageSearch, statusOfPage, type TrackerPageSearch } from "@/lib/city-tracker/city-tracker-page"
import type { TrackerCardList } from "@/lib/city-tracker/tracker-card"
import { RECENT_PLACES_KEPT } from "@/lib/city-tracker/tracker-browser-list"
import { trackerCardsByIds } from "@/server/city-tracker/cards"
import { previewTrackerPlace, readPublicTrackerPlace, readTrackerPage } from "@/server/city-tracker/public"
import {
  readTrackerMonth,
  readTrackerNeighbourhoods,
  readTrackerYear,
  type PublicTrackerMonth,
  type PublicTrackerNeighbourhoods,
  type PublicTrackerYear,
  type TrackerYearRow,
} from "@/server/city-tracker/time-pages"
import type {
  NamedLink,
  PublicTrackerPage,
  PublicTrackerPlace,
  PublicTrackerPlacePage,
  TrackerChoice,
  TrackerFilterChoices,
  TrackerGroup,
  TrackerPageOf,
} from "@/server/city-tracker/public"
import { siteWithTracker, takesTips } from "@/server/city-tracker/visitor-site"
import { siteById } from "@/server/directory/public"
import { adminGet } from "@/server/guards"
import { trackerSignUpBox, type PublicSignUpBox } from "@/server/newsletters/boxes"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

export type {
  NamedLink,
  PublicTrackerMonth,
  PublicTrackerNeighbourhoods,
  PublicTrackerPage,
  PublicTrackerPlace,
  PublicTrackerPlacePage,
  PublicTrackerYear,
  TrackerChoice,
  TrackerFilterChoices,
  TrackerGroup,
  TrackerYearRow,
}

/**
 * A visitor's doors to a site's City tracker (task city-tracker/01, Parts 8
 * and 33 to 43). All work with no account, and each is written down in
 * `src/app/open-endpoints.ts` with its reason. A switched-off page, or a
 * members-only one asked for by somebody signed out, answers the same as a
 * page that does not exist.
 */

/** A list of places, and what this visitor can do beside it. */
export type TrackerPageLoad = PublicTrackerPage & {
  takesTips: boolean
  /** What the newsletter box needs, or null while there is none to draw. */
  signUp: PublicSignUpBox | null
  /** The City tracker page's own title and line. */
  words: PageWords
}

const slugInput = z.string().min(1).max(160)

const readTrackerPageFn = createServerFn({ method: "GET" })
  .inputValidator(
    z.object({
      /** Whatever the address held. The handler reads it again with the route's own rule. */
      search: z.record(z.string().max(40), z.union([z.string().max(2_000), z.number(), z.boolean()])),
      /** A status's or a kind's own page, by its address part. */
      status: slugInput.optional(),
      kind: slugInput.optional(),
    })
  )
  .handler(async ({ data }): Promise<TrackerPageLoad | null> => {
    const open = await siteWithTracker()
    if (!open) return null
    const status = data.status ? statusOfPage(data.status) : undefined
    if (status === null) return null
    const search = readTrackerPageSearch(data.search)
    const of: TrackerPageOf = { status, kind: data.kind }
    const page = await readTrackerPage(open.site, search, of)
    if (!page) return null
    const [tips, signUp, words] = await Promise.all([
      takesTips(open.site.id),
      status || data.kind ? null : trackerSignUpBox(open.site.id),
      pageWordsFor(open.site, "city-tracker"),
    ])
    return { ...page, words, takesTips: tips, signUp }
  })

/** The City tracker page as the address asks for it, or null while it is closed. */
export function loadTrackerPage(search: TrackerPageSearch) {
  return readTrackerPageFn({ data: { search } })
}

/** One status's page. The page is the status, so one left in the address says nothing. */
export function loadTrackerStatusPage(status: string, { status: _status, built: _built, ...search }: TrackerPageSearch) {
  return readTrackerPageFn({ data: { status, search } })
}

/** One kind's page, or null for no such kind. */
export function loadTrackerKindPage(kind: string, { kind: _kind, ...search }: TrackerPageSearch) {
  return readTrackerPageFn({ data: { kind, search } })
}

const readPlaceFn = createServerFn({ method: "GET" })
  .inputValidator(z.object({ slug: slugInput }))
  .handler(async ({ data }): Promise<PublicTrackerPlacePage | null> => {
    const open = await siteWithTracker()
    return open && readPublicTrackerPlace(open.site, data.slug, open.view)
  })

/** One place by its address, or null: no such address, a draft and a closed page all answer the same. */
export function loadPublicTrackerPlace(slug: string) {
  return readPlaceFn({ data: { slug } })
}

const previewFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ id: z.string().min(1).max(36) }))
  .handler(async ({ data, context }): Promise<PublicTrackerPlacePage | null> => {
    const site = await siteById(await workspaceIdForRequest(context.user.id))
    return site && previewTrackerPlace(site, data.id)
  })

/** A draft as visitors would see it, for an admin alone (Part 16). */
export function loadTrackerPreview(id: string) {
  return previewFn({ data: { id } })
}

const readRecentPlacesFn = createServerFn({ method: "GET" })
  .inputValidator(z.object({ ids: z.array(z.string().max(36)).max(RECENT_PLACES_KEPT) }))
  .handler(async ({ data }): Promise<TrackerCardList | null> => {
    const open = data.ids.length ? await siteWithTracker() : null
    return open && trackerCardsByIds(open.site.id, data.ids)
  })

/** Fresh cards for the places this browser opened last. One deleted or unpublished is left out. */
export function loadRecentTrackerPlaces(ids: string[]) {
  return readRecentPlacesFn({ data: { ids } })
}

const readMonthFn = createServerFn({ method: "GET" })
  .inputValidator(z.object({ month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/) }))
  .handler(async ({ data }): Promise<PublicTrackerMonth | null> => {
    const open = await siteWithTracker()
    return open && readTrackerMonth(open.site, data.month)
  })

/** What opened, closed and started building in one month. */
export function loadTrackerMonth(month: string) {
  return readMonthFn({ data: { month } })
}

const readYearFn = createServerFn({ method: "GET" })
  .inputValidator(z.object({ year: z.string().regex(/^\d{4}$/) }))
  .handler(async ({ data }): Promise<PublicTrackerYear | null> => {
    const open = await siteWithTracker()
    return open && readTrackerYear(open.site, data.year)
  })

export function loadTrackerYear(year: string) {
  return readYearFn({ data: { year } })
}

const readNeighbourhoodsFn = createServerFn({ method: "GET" }).handler(async (): Promise<PublicTrackerNeighbourhoods | null> => {
  const open = await siteWithTracker()
  return open && readTrackerNeighbourhoods(open.site)
})

/** The busiest neighbourhoods, or null for a site that has none. */
export function loadTrackerNeighbourhoods() {
  return readNeighbourhoodsFn()
}
