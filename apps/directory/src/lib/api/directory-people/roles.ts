import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { bulkIdsInput } from "@/lib/api/bulk-change-input"
import { LISTING_TYPE_COLORS } from "@/lib/directory/listing-types"
import { PERSON_CARD_STYLES } from "@/lib/directory-people/person-fields"
import { PERSON_ROLE_INTRO_MAX, PERSON_ROLE_NAME_MAX, type PeopleRole } from "@/lib/directory-people/person-roles"
import {
  createPeopleRole,
  deletePeopleRoles,
  listPeopleRoles,
  peopleRoleDeleteImpact,
  updatePeopleRole,
  type PeopleRolePatch,
} from "@/server/directory-people/roles"
import { directoryPeopleRoles } from "@/server/directory-people/schema"
import { saveSiteOrder } from "@/server/directory/site-order"
import { adminGet, adminPost } from "@/server/guards"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

export type { PeopleRole, PeopleRolePatch }

/** The Roles list's doors (task people/01, Part 3), all admin-only and all about the site the admin has open. */

const idInput = z.string().min(1).max(36)
const name = z.string().max(PERSON_ROLE_NAME_MAX)

const loadFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }): Promise<PeopleRole[]> => listPeopleRoles(await workspaceIdForRequest(context.user.id)))

export function loadPeopleRoles() {
  return loadFn()
}

const createFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({
      name,
      pluralName: name.optional(),
      color: z.enum(LISTING_TYPE_COLORS),
      intro: z.string().max(PERSON_ROLE_INTRO_MAX).optional(),
      cardStyle: z.enum(PERSON_CARD_STYLES).optional(),
    })
  )
  .handler(async ({ data, context }) => createPeopleRole(await workspaceIdForRequest(context.user.id), data))

export function saveNewPeopleRole(input: Pick<PeopleRole, "name" | "color"> & Partial<Pick<PeopleRole, "pluralName" | "intro" | "cardStyle">>) {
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
          color: z.enum(LISTING_TYPE_COLORS),
          intro: z.string().max(PERSON_ROLE_INTRO_MAX),
          cardStyle: z.enum(PERSON_CARD_STYLES),
        })
        .partial(),
    })
  )
  .handler(async ({ data, context }) =>
    updatePeopleRole(await workspaceIdForRequest(context.user.id), data.id, data.patch)
  )

export function savePeopleRole(id: string, patch: PeopleRolePatch) {
  return updateFn({ data: { id, patch } })
}

const orderFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ ids: bulkIdsInput }))
  .handler(async ({ data, context }) => saveSiteOrder(directoryPeopleRoles, await workspaceIdForRequest(context.user.id), data.ids))

export function savePeopleRoleOrder(ids: string[]) {
  return orderFn({ data: { ids } })
}

const impactFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ ids: bulkIdsInput }))
  .handler(async ({ data, context }) => peopleRoleDeleteImpact(await workspaceIdForRequest(context.user.id), data.ids))

/** Who loses a role when these go, read before anything is deleted. */
export function loadPeopleRoleDeleteImpact(ids: string[]) {
  return impactFn({ data: { ids } })
}

const deleteFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ ids: bulkIdsInput }))
  .handler(async ({ data, context }) => deletePeopleRoles(await workspaceIdForRequest(context.user.id), data.ids))

export function removePeopleRoles(ids: string[]) {
  return deleteFn({ data: { ids } })
}
