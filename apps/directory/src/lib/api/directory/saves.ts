import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { bulkIdsInput } from "@/lib/api/bulk-change-input"
import { describeAuthError } from "@/lib/api/error-message"
import { SAVED_IDS_PER_READ } from "@/lib/directory/saved-marks-limit"
import { findCurrentUser } from "@/server/auth/security"
import { adminGet, adminPost, userGet, userPost } from "@/server/guards"
import { readPageVisibility } from "@/server/content/pages"
import { visitorSite } from "@/server/directory/public"
import {
  createSaveCollection,
  deleteSaveCollection,
  deleteSaveCollectionsAsAdmin,
  mostSavedListings,
  moveSavedItem,
  removeSavedItemAsAdmin,
  renameSaveCollection,
  renameSaveCollectionAsAdmin,
  savedCollectionForWorkspace,
  savedCollectionPageForWorkspace,
  savedCollectionsForUser,
  savedAmong,
  saveStateFor,
  setSaveCollectionPublic,
  setSaveCollectionPublicAsAdmin,
  setListingSaved,
  type SavedCollection,
  type SaveSubject,
} from "@/server/directory/saves"
import { onTheirSite } from "@/server/my-dashboard/who"
import {
  visitorWorkspaceId,
  workspaceIdForRequest,
} from "@/server/workspaces/for-request"

export function getSaveErrorMessage(error: unknown) {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : ""
  return (
    describeAuthError(message) ??
    (message || "Saved listings are unavailable right now. Please try again.")
  )
}

const listingIdSchema = z.object({ listingId: z.string().uuid() })

async function publicSiteId() {
  const workspaceId = await visitorWorkspaceId()
  if (!workspaceId) throw new Error("That site is not available.")
  return workspaceId
}

const loadSaveStateFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .inputValidator(listingIdSchema)
  .handler(async ({ data, context }) =>
    saveStateFor(await publicSiteId(), context.user.id, data.listingId)
  )

export function loadSaveState(listingId: string) {
  return loadSaveStateFn({ data: { listingId } })
}

const readSavedHereFn = createServerFn({ method: "GET" })
  .inputValidator(
    z.object({ ids: z.array(z.string().uuid()).max(SAVED_IDS_PER_READ) })
  )
  .handler(async ({ data }): Promise<string[] | null> => {
    // The account first: with nobody signed in there is no cookie, so this
    // answers without reading the database at all.
    const user = await findCurrentUser().catch(() => null)
    if (!user) return null
    const workspaceId = await visitorWorkspaceId()
    return workspaceId ? savedAmong(workspaceId, user.id, data.ids) : []
  })

/** Which of these listings, properties, people and City tracker places this visitor has saved here, or null with nobody signed in. */
export function loadSavedHere(ids: string[]) {
  return readSavedHereFn({ data: { ids } })
}

const setSavedFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(
    listingIdSchema.extend({
      collectionId: z.string().uuid(),
      saved: z.boolean(),
    })
  )
  .handler(async ({ data, context }) =>
    setListingSaved(await publicSiteId(), context.user.id, data)
  )

export function setSaved(input: {
  listingId: string
  collectionId: string
  saved: boolean
}) {
  return setSavedFn({ data: input })
}

const createSavedListFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(listingIdSchema.extend({ name: z.string().max(80) }))
  .handler(async ({ data, context }) =>
    createSaveCollection(await publicSiteId(), context.user.id, data)
  )

export function createSavedList(listingId: string, name: string) {
  return createSavedListFn({ data: { listingId, name } })
}

const loadMySavedFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .handler(async ({ context }) => onTheirSite(context.user, await savedCollectionsForUser(context.user.id)))

export function loadMySaved() {
  return loadMySavedFn()
}

const directoryIsOnFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .handler(async (): Promise<boolean> => {
    const site = await visitorSite()
    if (!site) return false
    // The visitor is signed in, so a directory kept for members is open to them.
    return (await readPageVisibility(site.id, "/directory")) !== "off"
  })

/** Whether the visited address has a directory a signed-in visitor can be sent to. */
export function loadDirectoryIsOn() {
  return directoryIsOnFn()
}

const removeFromSavedFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(
    z.object({
      workspaceId: z.string().uuid(),
      collectionId: z.string().uuid(),
      listingId: z.string().uuid(),
    })
  )
  .handler(({ data, context }) =>
    setListingSaved(data.workspaceId, context.user.id, {
      ...data,
      saved: false,
    })
  )

export function removeFromSaved(input: {
  workspaceId: string
  collectionId: string
  listingId: string
}) {
  return removeFromSavedFn({ data: input })
}

const setSavedListPublicFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(
    z.object({
      workspaceId: z.string().uuid(),
      collectionId: z.string().uuid(),
      isPublic: z.boolean(),
    })
  )
  .handler(({ data, context }) =>
    setSaveCollectionPublic(
      data.workspaceId,
      context.user.id,
      data.collectionId,
      data.isPublic
    )
  )

export function setSavedListPublic(input: {
  workspaceId: string
  collectionId: string
  isPublic: boolean
}) {
  return setSavedListPublicFn({ data: input })
}

const renameMySavedListFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(
    z.object({
      workspaceId: z.string().uuid(),
      collectionId: z.string().uuid(),
      name: z.string().max(80),
    })
  )
  .handler(({ data, context }) =>
    renameSaveCollection(
      data.workspaceId,
      context.user.id,
      data.collectionId,
      data.name
    )
  )

export function renameMySavedList(input: {
  workspaceId: string
  collectionId: string
  name: string
}) {
  return renameMySavedListFn({ data: input })
}

const savedThing = z.union([
  z.object({ listingId: z.string().uuid() }),
  z.object({ propertyId: z.string().uuid() }),
  z.object({ personId: z.string().uuid() }),
  z.object({ trackerPlaceId: z.string().uuid() }),
])
export type SavedThing = z.infer<typeof savedThing>

const moveSavedFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(
    z.object({
      workspaceId: z.string().uuid(),
      fromId: z.string().uuid(),
      to: z.union([z.object({ listId: z.string().uuid() }), z.object({ newName: z.string().max(80) })]),
      keep: z.boolean(),
      subject: savedThing,
    })
  )
  .handler(async ({ data, context }): Promise<SavedCollection[]> => {
    await moveSavedItem(data.workspaceId, context.user.id, data)
    return onTheirSite(context.user, await savedCollectionsForUser(context.user.id))
  })

/** Moves one saved thing to another list, or adds it there too with `keep`, and answers with every list. */
export function moveSaved(input: {
  workspaceId: string
  fromId: string
  to: { listId: string } | { newName: string }
  keep: boolean
  subject: SavedThing
}) {
  return moveSavedFn({ data: input })
}

const deleteMySavedListFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(
    z.object({
      workspaceId: z.string().uuid(),
      collectionId: z.string().uuid(),
    })
  )
  .handler(({ data, context }) =>
    deleteSaveCollection(data.workspaceId, context.user.id, data.collectionId)
  )

export function deleteMySavedList(input: {
  workspaceId: string
  collectionId: string
}) {
  return deleteMySavedListFn({ data: input })
}

export const SAVED_COLLECTION_SORT_COLUMNS = [
  "name",
  "owner",
  "visibility",
  "listings",
] as const

export type SavedCollectionSortColumn =
  (typeof SAVED_COLLECTION_SORT_COLUMNS)[number]

const savedCollectionPageSchema = z.object({
  search: z.string().max(120).optional(),
  sort: z.enum(SAVED_COLLECTION_SORT_COLUMNS).optional(),
  direction: z.enum(["asc", "desc"]).optional(),
  page: z.number().int().min(1).max(10_000).optional(),
  limit: z.number().int().min(1).max(100).optional(),
})

const loadSavesAdminFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(savedCollectionPageSchema)
  .handler(async ({ data, context }) => {
    const workspaceId = await workspaceIdForRequest(context.user.id)
    const page = data.page ?? 1
    const pageSize = data.limit ?? 50
    const [mostSaved, savedLists] = await Promise.all([
      mostSavedListings(workspaceId),
      savedCollectionPageForWorkspace(workspaceId, {
        search: data.search,
        sort: data.sort,
        direction: data.direction,
        limit: pageSize,
        offset: (page - 1) * pageSize,
      }),
    ])
    return {
      mostSaved,
      savedLists: { ...savedLists, page, pageSize },
    }
  })

export function loadSavesAdmin(input: {
  search?: string
  sort?: SavedCollectionSortColumn
  direction?: "asc" | "desc"
  page?: number
  limit?: number
}) {
  return loadSavesAdminFn({ data: input })
}

const adminSavedListSchema = z.object({ collectionId: z.string().uuid() })

const loadAdminSavedListFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(adminSavedListSchema)
  .handler(async ({ data, context }) => {
    return savedCollectionForWorkspace(
      await workspaceIdForRequest(context.user.id),
      data.collectionId
    )
  })

export function loadAdminSavedList(collectionId: string) {
  return loadAdminSavedListFn({ data: { collectionId } })
}

const adminRenameSavedListFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(adminSavedListSchema.extend({ name: z.string().max(80) }))
  .handler(async ({ data, context }) =>
    renameSaveCollectionAsAdmin(
      await workspaceIdForRequest(context.user.id),
      data.collectionId,
      data.name
    )
  )

export function adminRenameSavedList(collectionId: string, name: string) {
  return adminRenameSavedListFn({ data: { collectionId, name } })
}

const adminSetSavedListPublicFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(adminSavedListSchema.extend({ isPublic: z.boolean() }))
  .handler(async ({ data, context }) =>
    setSaveCollectionPublicAsAdmin(
      await workspaceIdForRequest(context.user.id),
      data.collectionId,
      data.isPublic
    )
  )

export function adminSetSavedListPublic(
  collectionId: string,
  isPublic: boolean
) {
  return adminSetSavedListPublicFn({ data: { collectionId, isPublic } })
}

/** A listing, a property, a person or a City tracker place in a saved list, never two. */
const savedItemSchema = z.union([
  z.object({ listingId: z.string().uuid() }).strict(),
  z.object({ propertyId: z.string().uuid() }).strict(),
  z.object({ personId: z.string().uuid() }).strict(),
  z.object({ trackerPlaceId: z.string().uuid() }).strict(),
])

const adminRemoveSavedItemFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(adminSavedListSchema.extend({ item: savedItemSchema }))
  .handler(async ({ data, context }) =>
    removeSavedItemAsAdmin(
      await workspaceIdForRequest(context.user.id),
      data.collectionId,
      data.item
    )
  )

/** Takes one listing, property, person or City tracker place out of somebody's saved list. */
export function adminRemoveSavedItem(collectionId: string, item: SaveSubject) {
  return adminRemoveSavedItemFn({ data: { collectionId, item } })
}

const adminDeleteSavedListsFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({ collectionIds: bulkIdsInput })
  )
  .handler(async ({ data, context }) =>
    deleteSaveCollectionsAsAdmin(
      await workspaceIdForRequest(context.user.id),
      data.collectionIds
    )
  )

export function adminDeleteSavedLists(collectionIds: string[]) {
  return adminDeleteSavedListsFn({ data: { collectionIds } })
}

export type {
  SaveCollectionState,
  SavedCollection,
  SavedPerson,
  SavedTrackerPlace,
  SavedProperty,
  SaveSubject,
  AdminSavedCollection,
  AdminSavedCollectionSummary,
} from "@/server/directory/saves"
