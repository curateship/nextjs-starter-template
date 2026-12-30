import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import type { TrackerDate } from "@/lib/city-tracker/tracker-date"
import { trackerDateInput } from "@/lib/city-tracker/tracker-input"
import { closeListing, closeQuestion, listingsLikePlace, makeListingFromPlace } from "@/server/city-tracker/listings-joined"
import { adminGet, adminPost } from "@/server/guards"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

/** The admin's doors between City tracker and the Directory (task city-tracker/01, Parts 9 to 11). */

const oneId = z.object({ id: z.string().min(1).max(36) })

const questionFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(oneId)
  .handler(async ({ data, context }) => closeQuestion(await workspaceIdForRequest(context.user.id), data.id))

/** What closing this listing would end, and what City tracker can take. */
export function loadCloseQuestion(listingId: string) {
  return questionFn({ data: { id: listingId } })
}

const closeFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(oneId.extend({ closed: trackerDateInput.nullable(), fixReports: z.boolean() }))
  .handler(async ({ data, context }) => {
    const { id, ...input } = data
    await closeListing(await workspaceIdForRequest(context.user.id), id, input, context.user.id)
  })

/** Closes a listing. `closed` is the day City tracker is told, or null to leave City tracker as it is. */
export function closeListingForGood(listingId: string, input: { closed: TrackerDate | null; fixReports: boolean }) {
  return closeFn({ data: { id: listingId, ...input } })
}

const likeFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(oneId)
  .handler(async ({ data, context }) => listingsLikePlace(await workspaceIdForRequest(context.user.id), data.id))

export function loadListingsLike(placeId: string) {
  return likeFn({ data: { id: placeId } })
}

const makeFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(oneId)
  .handler(async ({ data, context }) => makeListingFromPlace(await workspaceIdForRequest(context.user.id), data.id))

export function makeListingOf(placeId: string) {
  return makeFn({ data: { id: placeId } })
}
