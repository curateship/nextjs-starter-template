import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { createPlaceSaveCollection, placeSaveState, setPlaceSaved } from "@/server/city-tracker/saves"
import { siteWithTracker } from "@/server/city-tracker/visitor-site"
import { userGet, userPost } from "@/server/guards"

/** A signed-in visitor's doors to the City tracker places they saved (task city-tracker/01, Part 46). */

const id = z.string().uuid()

async function openSiteId() {
  const open = await siteWithTracker()
  if (!open) throw new Error("That place is not available to save.")
  return open.site.id
}

const loadPlaceSaveStateFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .inputValidator(z.object({ trackerPlaceId: id }))
  .handler(async ({ data, context }) => placeSaveState(await openSiteId(), context.user.id, data.trackerPlaceId))

/** The visitor's saved lists, and which of them hold this place. */
export function loadPlaceSaveState(trackerPlaceId: string) {
  return loadPlaceSaveStateFn({ data: { trackerPlaceId } })
}

const setPlaceSavedFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ trackerPlaceId: id, collectionId: id, saved: z.boolean() }))
  .handler(async ({ data, context }) => setPlaceSaved(await openSiteId(), context.user.id, data))

/** Puts a place into one of the visitor's lists, or takes it out. */
export function savePlaceTo(input: { trackerPlaceId: string; collectionId: string; saved: boolean }) {
  return setPlaceSavedFn({ data: input })
}

const createPlaceSavedListFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ trackerPlaceId: id, name: z.string().max(80) }))
  .handler(async ({ data, context }) => createPlaceSaveCollection(await openSiteId(), context.user.id, data))

/** Makes a new list with this place in it. */
export function createPlaceSavedList(trackerPlaceId: string, name: string) {
  return createPlaceSavedListFn({ data: { trackerPlaceId, name } })
}

const removePlaceFromSavedFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ workspaceId: id, collectionId: id, trackerPlaceId: id }))
  .handler(async ({ data, context }) => {
    // From the saved page, which holds every site's lists. The list has to be
    // this account's own on that site, and the place one of that site's.
    await setPlaceSaved(data.workspaceId, context.user.id, { ...data, saved: false })
  })

/** Takes a place out of one list, from the saved page. */
export function removePlaceFromSaved(input: { workspaceId: string; collectionId: string; trackerPlaceId: string }) {
  return removePlaceFromSavedFn({ data: input })
}
