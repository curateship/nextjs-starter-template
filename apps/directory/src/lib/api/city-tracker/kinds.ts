import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { bulkIdsInput } from "@/lib/api/bulk-change-input"
import { LISTING_TYPE_COLORS } from "@/lib/directory/listing-types"
import {
  TRACKER_CARD_STYLES,
  TRACKER_ICONS,
  TRACKER_KIND_INTRO_MAX,
  TRACKER_KIND_NAME_MAX,
  type TrackerKind,
} from "@/lib/city-tracker/tracker-fields"
import {
  createTrackerKind,
  deleteTrackerKinds,
  listTrackerKinds,
  trackerKindDeleteImpact,
  reorderTrackerKinds,
  updateTrackerKind,
  type TrackerKindPatch,
} from "@/server/city-tracker/kinds"
import { adminGet, adminPost } from "@/server/guards"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

export type { TrackerKind, TrackerKindPatch }

/** The Kinds list's doors (task city-tracker/01, Part 5), all admin-only and all about the site the admin has open. */

const idInput = z.string().min(1).max(36)
const name = z.string().max(TRACKER_KIND_NAME_MAX)

const loadFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }): Promise<TrackerKind[]> => listTrackerKinds(await workspaceIdForRequest(context.user.id)))

export function loadTrackerKinds() {
  return loadFn()
}

const createFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ name, pluralName: name.optional(), icon: z.enum(TRACKER_ICONS), color: z.enum(LISTING_TYPE_COLORS) }))
  .handler(async ({ data, context }) => createTrackerKind(await workspaceIdForRequest(context.user.id), data))

export function saveNewTrackerKind(input: { name: string; pluralName?: string; icon: TrackerKind["icon"]; color: TrackerKind["color"] }) {
  return createFn({ data: input })
}

const updateFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({
      id: idInput,
      patch: z
        .object({
          name,
          pluralName: name,
          slug: z.string().max(160),
          icon: z.enum(TRACKER_ICONS),
          color: z.enum(LISTING_TYPE_COLORS),
          intro: z.string().max(TRACKER_KIND_INTRO_MAX),
          cardStyle: z.enum(TRACKER_CARD_STYLES),
        })
        .partial(),
    })
  )
  .handler(async ({ data, context }) =>
    updateTrackerKind(await workspaceIdForRequest(context.user.id), data.id, data.patch)
  )

export function saveTrackerKind(id: string, patch: TrackerKindPatch) {
  return updateFn({ data: { id, patch } })
}

const orderFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ ids: bulkIdsInput }))
  .handler(async ({ data, context }) => reorderTrackerKinds(await workspaceIdForRequest(context.user.id), data.ids))

export function saveTrackerKindOrder(ids: string[]) {
  return orderFn({ data: { ids } })
}

const impactFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ ids: bulkIdsInput }))
  .handler(async ({ data, context }) => trackerKindDeleteImpact(await workspaceIdForRequest(context.user.id), data.ids))

/** How many places lose their kind when these go, read before anything is deleted. */
export function loadTrackerKindDeleteImpact(ids: string[]) {
  return impactFn({ data: { ids } })
}

const deleteFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ ids: bulkIdsInput }))
  .handler(async ({ data, context }) => deleteTrackerKinds(await workspaceIdForRequest(context.user.id), data.ids))

export function removeTrackerKinds(ids: string[]) {
  return deleteFn({ data: { ids } })
}
