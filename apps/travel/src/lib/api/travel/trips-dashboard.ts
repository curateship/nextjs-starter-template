import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { type WidgetLayout, widgetSizeFields } from "@/lib/admin-dashboard/overview-widgets"
import { PAGE_MAX_LENGTH } from "@/lib/notes/page-body"
import { coverImagesSchema, coverSchema } from "@/lib/notes/page-cover"
import { userGet, userPost } from "@/server/guards"
import { loadOverviewPlaces as readOverviewPlaces } from "@/server/travel/overview-places"
import { listTodaysRepeats } from "@/server/travel/todays-repeats"
import {
  countSavedPlaces,
  getTripsPageAndSections,
  listTripPlaces,
  loadTripsOverview,
  saveTripsPageBody,
  saveTripsSections,
  saveTripsWidgets,
  setTripsPageCover,
  setTripsPageLock,
} from "@/server/travel/trips-dashboard"

export type { OverviewPlaces } from "@/server/travel/overview-places"
export type { TodaysRepeat, TodaysRepeats } from "@/server/travel/todays-repeats"
export type { OverviewCard, TripMoney, TripPlace, TripsOverview, TripsSections } from "@/server/travel/trips-dashboard"

/**
 * The Trips dashboard's own records (Tyler, 12 Nov 2026): each person's left
 * page and Overview layout, Overview's figures, and the places from trips.
 * Every one is the signed-in person's own.
 */

const loadPageFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .handler(async ({ context }) => {
    const [{ page, sections, widgets }, savedCount] = await Promise.all([
      getTripsPageAndSections(context.user.id),
      countSavedPlaces(context.user.id),
    ])
    return { page, sections, savedCount, widgets }
  })

const sectionSchema = z.array(z.enum(["trips", "places"])).max(2)

const saveSectionsFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ hidden: sectionSchema, order: sectionSchema }))
  .handler(async ({ data, context }) => saveTripsSections(context.user.id, data))

const savePageFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ body: z.string().max(PAGE_MAX_LENGTH) }))
  .handler(async ({ data, context }) => saveTripsPageBody(context.user.id, data.body))

const lockPageFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ locked: z.boolean() }))
  .handler(async ({ data, context }) => setTripsPageLock(context.user.id, data.locked))

const coverFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ coverUrl: coverSchema, coverImages: coverImagesSchema }))
  .handler(async ({ data, context }) => setTripsPageCover(context.user.id, data))

const rowSchema = z.object({
  columns: z.number().int().min(0).max(4),
  spots: z.array(z.string().max(80).nullable()).max(4),
})

const saveWidgetsFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ top: rowSchema, bottom: rowSchema, ...widgetSizeFields }))
  .handler(async ({ data, context }): Promise<WidgetLayout> => saveTripsWidgets(context.user.id, data))

const overviewFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .handler(async ({ context }) => loadTripsOverview(context.user.id))

const todaysRepeatsFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .handler(async ({ context }) => listTodaysRepeats(context.user.id))

const tripPlacesFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .handler(async ({ context }) => listTripPlaces(context.user.id))

const overviewPlacesFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .handler(async ({ context }) => readOverviewPlaces(context.user.id))

/** What repeats today on the trips that are on (Travel features 9, part 134). */
export function loadTodaysRepeats() {
  return todaysRepeatsFn()
}
/** The read on its way, in the browser alone, so the left page and Overview's layout come in one request. */
let pageRead: ReturnType<typeof loadPageFn> | null = null

/** The left page, the Dashboards block's hidden sections and order, how many saved places there are, and Overview's layout. */
export function loadTripsPage() {
  // Never shared on the server, where the next request may be somebody else's.
  if (typeof window === "undefined") return loadPageFn()
  pageRead ??= loadPageFn().finally(() => {
    pageRead = null
  })
  return pageRead
}
export function saveTripsPageSections(sections: { hidden: ("trips" | "places")[]; order: ("trips" | "places")[] }) {
  return saveSectionsFn({ data: sections })
}
export function saveTripsPage(body: string) {
  return savePageFn({ data: { body } })
}
export function lockTripsPage(locked: boolean) {
  return lockPageFn({ data: { locked } })
}
export function setTripsPageCoverPhoto(cover: { coverUrl: string | null; coverImages: string[] }) {
  return coverFn({ data: cover })
}
/** Overview's layout, from the same request as the left page when both are asked for as the dashboard opens. */
export function loadTripsWidgets(): Promise<WidgetLayout> {
  return loadTripsPage().then((read) => read.widgets)
}
export function saveTripsWidgetLayout(layout: WidgetLayout) {
  return saveWidgetsFn({ data: layout })
}
/** Must do, Ideas and each trip's money, for Overview's widgets. */
export function loadTripsOverviewFigures() {
  return overviewFn()
}
/** Cards marked Done or ticked Would go again, for the Places section's Go again and Been tabs. */
export function loadTripPlaces() {
  return tripPlacesFn()
}
/** The best rated places and the countries been to, for Overview's Best rated, Countries and World map. */
export function loadOverviewPlaces() {
  return overviewPlacesFn()
}
