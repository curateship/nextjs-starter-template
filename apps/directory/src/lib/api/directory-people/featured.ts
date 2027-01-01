import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { spotIdInput, spotQueryOf, type SpotsInput, spotsInput } from "@/lib/api/directory/featured-spots-input"
import type { FeaturedPersonRow } from "@/lib/directory-people/featured-people"
import {
  featuredPeople,
  setPersonFeatured,
  stopFeaturingPerson,
} from "@/server/directory-people/featured-people"
import { adminGet, adminPost } from "@/server/guards"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

/**
 * The admin's doors to featured people (task people/01, Part 55). Somebody's
 * own Feature button goes through `api/directory/featured.ts`, with the other
 * paid spots.
 */

const idInput = z.string().min(1).max(36)

export type FeaturedPeoplePage = { rows: FeaturedPersonRow[]; total: number; page: number; pageSize: number }

const loadFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(spotsInput)
  .handler(async ({ data, context }): Promise<FeaturedPeoplePage> => {
    const { query, page, pageSize } = spotQueryOf(data)
    return { ...(await featuredPeople(await workspaceIdForRequest(context.user.id), query)), page, pageSize }
  })

export function loadFeaturedPeoplePage(input: SpotsInput) {
  return loadFn({ data: input })
}

const stopFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(spotIdInput)
  .handler(async ({ data, context }) =>
    stopFeaturingPerson(await workspaceIdForRequest(context.user.id), data, context.user.id)
  )

/** Ends one spot: the admin's switch off, or a paid spot revoked with no refund. */
export function endFeaturedPersonSpot(input: { kind: "admin" | "paid"; id: string }) {
  return stopFn({ data: input })
}

const setFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id: idInput, on: z.boolean() }))
  .handler(async ({ data, context }) =>
    setPersonFeatured(await workspaceIdForRequest(context.user.id), data.id, data.on)
  )

/** The admin's free Featured switch on somebody published. */
export function savePersonFeatured(id: string, on: boolean) {
  return setFn({ data: { id, on } })
}
